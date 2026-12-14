"""Local-only dashboard, saved reports and a single background analyst."""
import asyncio
from contextlib import closing
from datetime import date, timedelta
import json
import os
import re
import sqlite3
import threading

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, SecretStr
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import ROOT
from .product import router
from .charts import select_series, NAMES
from .history import History, ROOT as REPORTS, clean
from .report_page import render_answer

load_dotenv(ROOT / ".env")
WEB = ROOT / "web"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(router)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1","localhost"])
app.mount("/assets", StaticFiles(directory=WEB/"dist",check_dir=False), name="assets")
lock = threading.Lock()
current = {}
model = os.getenv("LLM_MODEL") or "qwen4-35b-a3b"


@app.middleware("http")
async def local(request: Request, call_next):
    origin = request.headers.get("origin")
    if (origin and origin != "http://" + request.headers.get("host","")) or (
        request.method == "POST" and request.headers.get("x-pa") != "1"):
        return JSONResponse({"detail":"Только из локального приложения"},403)
    response = await call_next(request)
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def index():
    return FileResponse(WEB/"index.html")


@app.get("/api/status")
def status():
    return dict(configured=bool(os.getenv("NEURALDEEP_API_KEY","").strip()), model=model, job=current.copy())


@app.get("/api/metrics")
def metrics():
    path = ROOT/"data/world.db"
    if not path.exists():
        raise HTTPException(404,"Сначала создайте учебную базу командой python -m synth.generate")
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        rows = [dict(r) for r in db.execute("""
            SELECT date, platform, metric, value FROM daily_metrics_by_platform
            UNION ALL SELECT date, 'all', metric, value FROM daily_metrics ORDER BY date""")]
        if not rows:
            raise HTTPException(409,"Витрины пусты. Выполните python -m synth.build_metrics")
        end = rows[-1]["date"]
        start = rows[0]["date"]
        cohorts = [dict(r) for r in db.execute("""
            WITH per_user AS (
              SELECT u.user_id,u.platform,u.signup_date,
                MAX(a.date=date(u.signup_date,'+1 day')) AS d1,
                MAX(a.date=date(u.signup_date,'+3 day')) AS d3,
                MAX(a.date=date(u.signup_date,'+7 day')) AS d7,
                MAX(a.date=date(u.signup_date,'+14 day')) AS d14,
                MAX(a.date=date(u.signup_date,'+30 day')) AS d30
              FROM users u LEFT JOIN daily_activity a ON a.user_id=u.user_id
                AND a.date BETWEEN u.signup_date AND date(u.signup_date,'+30 day')
              WHERE u.signup_date BETWEEN ? AND ?
              GROUP BY u.user_id
            ) SELECT signup_date AS date,platform,count(*) AS n,
                coalesce(sum(d1),0) d1,coalesce(sum(d3),0) d3,coalesce(sum(d7),0) d7,
                coalesce(sum(d14),0) d14,coalesce(sum(d30),0) d30
              FROM per_user GROUP BY signup_date,platform ORDER BY signup_date""",(start,end))]
    return dict(rows=rows,cohorts=cohorts,end=end)


def folder(rid):
    if not re.fullmatch(r"\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_(?:\d+|archive)",rid):
        raise HTTPException(404)
    p = REPORTS/rid
    if not p.is_dir() or p.resolve().parent != REPORTS.resolve():
        raise HTTPException(404)
    return p


def read(p):
    return p.read_text(encoding="utf8")


@app.get("/api/reports")
def reports():
    items = []
    for p in sorted(REPORTS.glob("*"), reverse=True):
        if (p/"report.md").exists() and (p/"question.txt").exists():
            items.append(dict(id=p.name,question=read(p/"question.txt"),state=read(p/"report.md").splitlines()[0].strip("# ")))
    return items


@app.get("/api/reports/{rid}")
def report(rid: str):
    p = folder(rid)
    # Legacy SQL results can contain NaN or Infinity, which are not JSON values.
    # Preserve the missing observation instead of displaying a misleading zero.
    actions = json.loads(read(p/"actions.json"), parse_constant=lambda _: None)
    graphs = []
    for key,(axis,platforms,values,step) in select_series(actions).items():
        graphs.append(dict(key=key,step=step,axis=[str(d).upper() for d in axis],
            lines=[dict(name=NAMES.get(pl,pl), data=[values.get((d,pl)) for d in axis]) for pl in platforms]))
    datasets=[]
    for i,a in enumerate(actions,1):
        r=a.get("result") or {}
        if a["tool"] in ("run_sql","build_chart") and r.get("rows") and r.get("columns") and not r.get("truncated"):
            datasets.append(dict(step=i,rows=r["rows"],columns=r["columns"],chart=r.get("chart"),omitted=r.get("omitted",0)))
    answer = read(p/"report.md").partition("\n\n")[2].rpartition("\n\n## Вопрос")[0]
    return dict(datasets=datasets, graphs=graphs, answer=answer,
                answer_html=render_answer(answer), actions=public_steps(actions))


def public_steps(actions):
    """Only send the same safe, human-readable step fields during and after a run."""
    return [{key: clean(str(a.get(key, ""))) for key in ("label", "status", "time")}
            for a in actions]


@app.get("/api/reports/{rid}/{filename}")
def file(rid:str,filename:str):
    if filename not in {"report.html","report.md","actions.json","queries.sql","question.txt"}:
        raise HTTPException(404)
    return FileResponse(folder(rid)/filename,media_type="text/html" if filename=="report.html" else "text/plain")


class Ask(BaseModel):
    question: str = Field(min_length=1,max_length=6000)
    key: SecretStr = SecretStr("")
    previous: list[str] = Field(default_factory=list,max_length=5)


class Progress(History):
    def save(self,state,answer):
        super().save(state,answer)
        current["actions"] = public_steps(self.actions)


def work(log,key,context):
    try:
        from .agent import _loop
        result = asyncio.run(_loop(log.task,model,key,30,None,None,log,context))
        log.save("Анализ завершён",result["text"])
        current.update(state="done")
    except Exception as ex:
        error = clean(str(ex)) if isinstance(ex,RuntimeError) else "Не удалось завершить анализ · "+type(ex).__name__
        current.update(error=error,state="error")
        log.save("Запуск прерван",error)
    finally:
        lock.release()


@app.post("/api/ask")
def ask(data:Ask):
    key = data.key.get_secret_value().strip() or os.getenv("NEURALDEEP_API_KEY","").strip()
    if not key or not data.question.strip():
        raise HTTPException(400,"Введите вопрос и ключ NeuralDeep")
    if not lock.acquire(False):
        raise HTTPException(409,"Дождитесь окончания текущего анализа")
    try:
        context = []
        for rid in data.previous:
            p = folder(rid)
            context.extend([{"role":"user","content":read(p/"question.txt")[:3000]},
                {"role":"assistant","content":report(rid)["answer"][:7000]}])
        log = Progress(data.question.strip())
        current.update(id=log.path.name,state="running",error="",actions=[],question=log.task)
        threading.Thread(target=work,args=(log,key,context),daemon=True).start()
        return {"id":log.path.name}
    except Exception:
        lock.release()
        raise
