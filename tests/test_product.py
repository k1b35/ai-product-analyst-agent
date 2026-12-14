from contextlib import closing
from datetime import date,timedelta
from types import SimpleNamespace
import json
import sqlite3

import pytest
from fastapi import HTTPException

from pa_agent.product import build_product, read_tests, power_plan
from pa_agent.visuals import prepare
from pa_agent.toolbox import Toolbox
from pa_agent.agent import dispatch
from pa_agent.history import History


@pytest.fixture(scope="module")
def product(fresh_world):
    return build_product(fresh_world,1)


def test_rolling(product,fresh_world):
    with closing(sqlite3.connect(fresh_world)) as con:
        last=product["dates"][-1]
        for p in ("all","android","ios","web"):
            r=next(x for x in product["rows"] if x["date"]==last and x["platform"]==p)
            for days,k in [(1,"dau"),(7,"wau"),(30,"mau")]:
                n=con.execute("""SELECT COUNT(DISTINCT user_id) FROM daily_activity
                    WHERE date>=date(?,?) AND (platform=? OR ?='all')""",(last,f"-{days-1} days",p,p)).fetchone()[0]
                assert r[k]==n
            assert r["stickiness"]==pytest.approx(r["dau"]/r["mau"])
            assert r["revenue"]==pytest.approx(r["arpu"]*r["dau"])
            assert 0<=r["churn"]<=1
            assert r["ltv30"] is None
        first=product["rows"][0]
        assert first["mau"] is None and first["wau"] is None and first["likes"] is None


def test_funnel(product,fresh_world):
    end=product["dates"][-3]
    start=product["dates"][-30]
    events=[x for x in product["events"] if start<=x["signup"]<=end]
    ns=[sum(x["n"] for x in events if x[field] and x[field]<=end) for field in ("signup","activation","trade")]
    with closing(sqlite3.connect(fresh_world)) as db:
        direct=db.execute("""SELECT count(DISTINCT u.user_id),count(DISTINCT a.user_id),
            count(DISTINCT CASE WHEN trades>0 THEN a.user_id END) FROM users u
            LEFT JOIN daily_activity a ON a.user_id=u.user_id AND a.date BETWEEN u.signup_date AND ?
            WHERE signup_date BETWEEN ? AND ?""",(end,start,end)).fetchone()
        assert ns==list(direct)
        lt=next(r for r in product["rows"] if r["date"]==start and r["platform"]=="all")
        money=db.execute("""SELECT sum(commission_rub) / count(DISTINCT u.user_id) FROM users u
          LEFT JOIN daily_activity a ON a.user_id=u.user_id AND a.date BETWEEN u.signup_date AND date(u.signup_date,'+29 day')
          WHERE signup_date=?""",(start,)).fetchone()[0]
        assert lt["ltv30"]==pytest.approx(money)


def test_experiment_dashboard(fresh_world):
    tests=read_tests(fresh_world,1)
    assert len(tests)==7
    assert {"valid_win","invalid","in_progress","underpowered","guardrail_violation"}<={r["verdict"] for r in tests}
    for r in tests:
        for group in ("control","treatment"):
            assert sum(r["distribution"][group])==pytest.approx(1)
            assert all(0<=d[group]<=1 for d in r["daily"])
        assert 0<=r["plan"]["power"]<=1
        assert len(r["daily"])<=14
    json.dumps(tests,allow_nan=False)


def test_calculator():
    params=dict(kind="binary",baseline=.1,sd=1,delta=.02,alpha=.05)
    n=power_plan(**params,sample=500)["required"]
    assert 3800<n<3900 and power_plan(**params,sample=n)["power"]>=.8
    assert power_plan("continuous",.1,10,2,.05,400)["required"]==393
    with pytest.raises(HTTPException):
        power_plan("binary",.98,1,.03,.05,200)


def test_agent_graph(policy,engine,tmp_path):
    box=Toolbox(policy,engine)
    args=dict(sql="SELECT date, platform, avg(commission_rub) AS arpu FROM daily_activity GROUP BY date,platform ORDER BY date",
              title="ARPU <script>bad()</script>",x="date",y="arpu",series="platform",kind="line",unit="₽")
    fn=SimpleNamespace(name="build_chart",arguments=json.dumps(args))
    history=History("Тест",tmp_path/"chart")
    history.begin(fn)
    raw=dispatch(box,fn)
    assert len(json.loads(raw)["rows"])==273
    history.end(raw)
    history.save("Готово","Вывод")
    html=(history.path/"report.html").read_text(encoding="utf8")
    assert 'class="dynamic"' in html and "sha256-" in html and "<script>bad()" not in html
    assert "avg(commission_rub)" in (history.path/"queries.sql").read_text(encoding="utf8")
    args["sql"]="DROP TABLE daily_activity"
    assert "error" in box.call("build_chart",**args)


@pytest.mark.parametrize("kind",["pie","bar","line","scatter","boxplot","heatmap","histogram","funnel"])
def test_chart_types(kind):
    data=dict(columns=["x","y","g"],rows=[dict(x=1,y=12,g="A"),dict(x=2,y=7,g="B")])
    r=prepare(data,"Demo",kind,"x","y","g" if kind=="heatmap" else "")
    assert r["chart"]["kind"]==kind and r["n_rows"]==2
    with pytest.raises(ValueError):
        prepare(dict(data,truncated=True),"Demo",kind,"x","y")
    with pytest.raises(ValueError):
        prepare(data,"Demo",kind,"x","g")


def test_web_model_to_offline_report(monkeypatch,tmp_path,fresh_world,policy):
    """No network: real FastAPI, OpenAI serialization, SQLite guard and report."""
    import httpx
    import asyncio
    import base64
    import hashlib
    import re
    from pa_agent import agent,webapp,history
    from openai import AsyncOpenAI
    monkeypatch.setattr(history,"ROOT",tmp_path/"runs")
    monkeypatch.setattr(webapp,"REPORTS",tmp_path/"runs")
    monkeypatch.setattr(webapp,"current",{})
    monkeypatch.delenv("PA_DB_URL",raising=False)
    monkeypatch.setenv("PA_SQLITE_PATH",str(fresh_world))
    monkeypatch.setenv("LLM_BASE_URL","https://mock.invalid/v1")
    monkeypatch.setattr(agent,"AsyncOpenAI",lambda **kw: AsyncOpenAI(
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(answer)),**kw))
    def answer(request):
        body=json.loads(request.content)
        assert any(x["function"]["name"]=="build_chart" for x in body["tools"])
        if body["messages"][-1]["role"]=="user":
            args=dict(sql="SELECT date,platform, AVG(commission_rub) AS arpu FROM daily_activity GROUP BY date,platform ORDER BY date",
                      title="ARPU",kind="line",x="date",y="arpu",series="platform")
            msg={"role":"assistant","tool_calls":[{"type":"function","id":"a","function":{"name":"build_chart","arguments":json.dumps(args)}}]}
            reason="tool_calls"
        else:
            assert json.loads(body["messages"][-1]["content"])["n_rows"]==273
            msg={"role":"assistant","content":"График готов."}
            reason="stop"
        return httpx.Response(200,json={"id":"test","model":"test","created":1,"object":"chat.completion","choices":[{"message":msg,"index":0,"finish_reason":reason}]})
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=webapp.app),base_url="http://127.0.0.1:8765") as c:
            r=await c.post("/api/ask",json={"question":"Построй ARPU","key":"fake-key"},headers={"x-pa":"1"})
            rid=r.json()["id"]
            for _ in range(250):
                if not webapp.lock.locked():
                    break
                await asyncio.sleep(.04)
            job=(await c.get("/api/status")).json()["job"]
            assert job["state"]=="done", job
            assert "График" in job["actions"][0]["label"]
            url="/api/reports/"+rid
            info=(await c.get(url)).json()
            assert len(info["datasets"][0]["rows"])==273
            assert info["answer"]=="График готов."
            html=(await c.get(url+"/report.html")).text
            assert "fake-key" not in html
            js=re.search(r"<script>(.*?)</script>",html,re.S)[1].replace("\r\n","\n")
            assert base64.b64encode(hashlib.sha256(js.encode()).digest()).decode() in html
    asyncio.run(scenario())
