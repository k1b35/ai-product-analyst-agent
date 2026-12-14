import asyncio
import json
from types import SimpleNamespace
from unittest.mock import Mock

import httpx
from openai import AsyncOpenAI
from pa_agent import agent


def test_tool_roundtrip(monkeypatch):
    monkeypatch.setenv("NEURALDEEP_API_KEY", "local-test")
    monkeypatch.setenv("LLM_BASE_URL", "https://mock.invalid/v1")
    box = Mock()
    box.call.return_value = {"tables": ["users"]}
    monkeypatch.setattr(agent, "Toolbox", lambda policy: box)

    def respond(request):
        body = json.loads(request.content)
        assert len(body["tools"]) == 16
        messages = body["messages"]
        if len(messages) == 2:
            message = {"role": "assistant", "tool_calls": [
                {"id": "a", "type": "function", "function": {
                    "name": "describe_schema", "arguments": "{}"}}]}
            reason = "tool_calls"
        else:
            assert messages[-1]["tool_call_id"] == "a"
            assert json.loads(messages[-1]["content"]) == {"tables": ["users"]}
            message = {"role": "assistant", "content": "users"}
            reason = "stop"
        return httpx.Response(200, json={"id": "test", "model": body["model"],
            "object": "chat.completion", "created": 1,
            "choices": [{"index": 0, "message": message, "finish_reason": reason}]})

    monkeypatch.setattr(agent, "AsyncOpenAI", lambda **kw: AsyncOpenAI(
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)), **kw))
    result = asyncio.run(agent.run_agent("schema", verbose=False))
    assert result["text"] == "users" and result["turns"] == 2
    box.call.assert_called_once_with("describe_schema")


def test_invalid_tool_calls():
    box = Mock()
    for name, args in [("unknown", "{}"), ("run_sql", "{}"), ("run_sql", "{")]:
        assert "error" in agent.dispatch(box, SimpleNamespace(name=name, arguments=args))
    box.call.assert_not_called()

def test_history_roundtrip(monkeypatch, tmp_path):
    from pa_agent import history
    monkeypatch.setattr(history, "ROOT", tmp_path)
    monkeypatch.setenv("NEURALDEEP_API_KEY", "local-test")
    async def loop(task, model, key, limit, box, policy, log):
        log.begin(SimpleNamespace(name="run_sql", arguments='{"sql":"SELECT 1"}'))
        log.end('{"n_rows":1,"rows":[1]}')
        return {"text": "<script>test</script> local-test"}
    monkeypatch.setattr(agent, "_loop", loop)
    asyncio.run(agent.run_agent("test local-test"))
    folder = next(tmp_path.iterdir())
    files = {p.name: p.read_text(encoding="utf8") for p in folder.iterdir()}
    assert len(files) == 5 and "local-test" not in str(files)
    assert "SELECT 1" in files["queries.sql"]
    assert "<script>" not in files["report.html"]
    assert json.loads(files["actions.json"])[0]["result"]["n_rows"] == 1


def test_interrupted(monkeypatch, tmp_path):
    from pa_agent import history
    import pytest
    monkeypatch.setattr(history, "ROOT", tmp_path)
    monkeypatch.setenv("NEURALDEEP_API_KEY", "local-test")
    async def loop(*args):
        raise RuntimeError("test")
    monkeypatch.setattr(agent, "_loop", loop)
    with pytest.raises(RuntimeError):
        asyncio.run(agent.run_agent("question"))
    assert "Запуск прерван" in next(tmp_path.glob("*/report.html")).read_text(encoding="utf8")


def test_html_report_markdown():
    from pa_agent.report_page import render_answer
    html = render_answer("## Анализ\n- **Готово**\n\n| ОС | D1 |\n|---|---|\n| iOS | 27% |\n\n<script>bad()</script>")
    assert "<h2>Анализ</h2>" in html and "<strong>Готово</strong>" in html
    assert "<th>ОС</th>" in html and "<td>27%</td>" in html
    assert "<script>" not in html
