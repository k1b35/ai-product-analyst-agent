import asyncio
import json
from types import SimpleNamespace
import httpx
from pa_agent import webapp as w


def test_dashboard_api(tmp_path,monkeypatch):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=w.app),base_url="http://127.0.0.1:8765") as client:
            assert (await client.get("/")).status_code==200
            assert (await client.get("/api/status",headers={"host":"untrusted.invalid"})).status_code==400
            assert (await client.post("/api/ask",json={"question":"hello"})).status_code==403
            assert (await client.get("/api/reports/invalid/report.html")).status_code==404
            assert (await client.post("/api/ask",headers={"x-pa":"1"},json={"question":" "})).status_code==400
            from pa_agent import agent,history
            async def fake(task,model,key,limit,box,policy,log,context):
                assert key=="fake-key"
                log.begin(SimpleNamespace(name="run_sql", arguments=json.dumps({"sql": "SELECT 1"})))
                assert w.status()["job"]["actions"][0]["status"] == "В работе"
                log.end(json.dumps({"n_rows": 1}))
                return {"text":"**Тест**\n\n<script>alert(1)</script>"}
            monkeypatch.setattr(agent,"_loop",fake)
            monkeypatch.setattr(w,"REPORTS",tmp_path)
            monkeypatch.setattr(history,"ROOT",tmp_path)
            data={"question":"Проверь","key":"fake-key"}
            rid=(await client.post("/api/ask",headers={"x-pa":"1"},json=data)).json()["id"]
            for _ in range(100):
                await asyncio.sleep(.02)
                if not w.lock.locked():
                    break
            report = (await client.get("/api/reports/"+rid)).json()
            assert report["answer"].startswith("**Тест**")
            assert "<strong>Тест</strong>" in report["answer_html"]
            assert "<script>" not in report["answer_html"]
            assert report["actions"] == w.status()["job"]["actions"]
            step, = report["actions"]
            assert set(step) == {"label", "time", "status"}
            assert "SELECT 1" in step["label"]
            assert "Строк получено" in step["status"]
            assert "fake-key" not in (await client.get("/api/status")).text
    asyncio.run(run())


def test_legacy_progress(monkeypatch):
    monkeypatch.setenv("NEURALDEEP_API_KEY", "secret-for-test")
    step, = w.public_steps([{"label": "SQL · secret-for-test", "params": {"sql": "private"}}])
    assert step == {"label": "SQL · [скрыто]", "status": "", "time": ""}


def test_legacy_missing_values(tmp_path, monkeypatch):
    monkeypatch.setattr(w, "REPORTS", tmp_path)
    rid = "2026-12-10_15-45-20_111"
    folder = tmp_path / rid
    folder.mkdir()
    path = folder / "actions.json"
    raw = ('[{"tool":"run_sql","result":{"columns":["x"],'
           '"rows":[{"x":NaN},{"x":Infinity},{"x":-Infinity},{"x":0}]}}]')
    path.write_text(raw, encoding="utf8")
    (folder / "report.md").write_text("# Test\n\nOK", encoding="utf8")
    result = w.report(rid)
    assert [row["x"] for row in result["datasets"][0]["rows"]] == [None, None, None, 0]
    json.dumps(result, allow_nan=False)
    assert path.read_text(encoding="utf8") == raw
