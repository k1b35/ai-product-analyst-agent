"""Read-only analytics for the bundled InvestSocial database."""
from collections import defaultdict
from contextlib import closing
from datetime import date, timedelta
from functools import lru_cache
import math
import sqlite3

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
from . import ROOT

router = APIRouter(prefix="/api")
DB = ROOT / "data/world.db"


def snapshot():
    if not DB.is_file():
        raise HTTPException(404, "Нет учебной базы data/world.db")
    return DB, DB.stat().st_mtime_ns


def ratio(a, b):
    return a/b if b else None


@router.get("/product")
def product():
    return build_product(*snapshot())


@lru_cache(maxsize=2)
def build_product(path, version):
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as c:
        c.row_factory = sqlite3.Row
        c.execute("BEGIN")
        first, last = c.execute("SELECT MIN(date), MAX(date) FROM daily_activity").fetchone()
        if not last:
            raise HTTPException(409,"Нет наблюдений")
        end = date.fromisoformat(last)
        start = max(date.fromisoformat(first), end-timedelta(days=149))
        dates = [(start+timedelta(days=i)).isoformat() for i in range((end-start).days+1)]
        # Only aggregates leave this function. In particular, no user IDs reach the UI.
        records = {}
        for r in c.execute("""SELECT date,platform, SUM(sessions) sessions,SUM(posts) posts,
            SUM(trades) trades, SUM(commission_rub) revenue, COUNT(DISTINCT CASE WHEN trades>0 THEN user_id END) traders,
            COUNT(DISTINCT CASE WHEN commission_rub>0 THEN user_id END) payers
            FROM daily_activity WHERE date>=? GROUP BY date,platform""",(dates[0],)):
            records[r["date"],r["platform"]] = dict(r)
        active = defaultdict(set)
        for d,p,u in c.execute("SELECT date,platform,user_id FROM daily_activity WHERE date>=?",(dates[0],)):
            active[d,p].add(u)
            active[d,"all"].add(u)
        likes = {(d,p):n for d,p,n in c.execute("""SELECT a.date,u.platform,SUM(a.likes)
            FROM posts a JOIN users u USING(user_id) GROUP BY a.date,u.platform""")}
        cohorts = {(r["date"],r["platform"]):dict(r) for r in c.execute("""
            WITH people AS (
              SELECT u.signup_date AS date,u.platform,u.user_id,
                COUNT(a.date)>0 AS activated, MAX(CASE WHEN a.trades>0 THEN 1 ELSE 0 END) AS converted,
                SUM(coalesce(a.commission_rub,0)) AS money
              FROM users u LEFT JOIN daily_activity a ON a.user_id=u.user_id
                AND a.date BETWEEN u.signup_date AND date(u.signup_date,'+29 days')
              WHERE u.signup_date>=? AND u.signup_date<=? GROUP BY u.user_id
            ) SELECT date,platform,count(*) AS registrations,sum(activated) AS activated,
              sum(converted) converted,sum(money) money FROM people GROUP BY date,platform""",(dates[0],last))}
        # Separate funnel uses first events, so custom date ranges can end before the last observation.
        events = [dict(r) for r in c.execute("""
            WITH people AS (
              SELECT u.signup_date AS signup,u.platform,u.user_id,min(a.date) AS activation,
              min(CASE WHEN a.trades>0 THEN a.date END) AS trade
              FROM users u LEFT JOIN daily_activity a ON a.user_id=u.user_id AND a.date>=u.signup_date
              WHERE u.signup_date BETWEEN ? AND ? GROUP BY u.user_id
            ) SELECT signup,platform,activation,trade,count(*) n FROM people GROUP BY signup,platform,activation,trade""",
            (dates[0],last))]
    rows = []
    platforms = sorted({p for _,p in records})
    for p in [*platforms,"all"]:
        parts = platforms if p=="all" else [p]
        for i,d in enumerate(dates):
            daily = active[d,p]
            if not daily:
                continue
            def window(length, offset=0):
                if i+1 < length+offset:
                    return None
                sets = [active[t,p] for t in dates[i+1-length-offset:i+1-offset]]
                return set.union(*sets) if all(sets) else None
            week, previous, month = window(7),window(7,7),window(30)
            def total(k):
                return sum(records.get((d,q),{}).get(k,0) for q in parts)
            def cohort(k):
                return sum(cohorts.get((d,q),{}).get(k,0) for q in parts)
            n = len(daily)
            new = cohort("registrations")
            likes_n = sum(likes.get((d,q),0) for q in parts) if any((d,q) in likes for q in platforms) else None
            rows.append(dict(date=d,platform=p,dau=n,wau=len(week) if week else None,
                mau=len(month) if month else None,stickiness=n/len(month) if month else None,
                churn=len(previous-week)/len(previous) if previous and week else None,
                revenue=round(total("revenue"),2),arpu=total("revenue")/n,
                arppu=ratio(total("revenue"),total("payers")),traders=total("traders"),
                ltv30=ratio(cohort("money"),new) if i+30<=len(dates) else None,
                sessions=total("sessions"),sessions_user=total("sessions")/n, posts=total("posts"),
                likes=likes_n,likes_user=likes_n/n if likes_n is not None else None,
                registrations=new,conversion_rate=total("traders")/n,trades=total("trades")))
    return {"rows":rows,"events":events,"dates":dates}


class Design(BaseModel):
    kind: Literal["binary","continuous"]
    baseline: float = Field(gt=0,lt=1,default=.1)
    sd: float = Field(gt=0, le=1e8,default=1)
    delta: float = Field(ge=1e-7,le=1e8)
    alpha: float = Field(ge=.001,le=.2,default=.05)
    power: float = Field(ge=.5,le=.999,default=.8)
    sample: int = Field(ge=2,le=1000000000,default=1000)


def power_plan(kind, baseline, sd, delta, alpha, sample, power=.8):
    from scipy.stats import norm
    if kind=="binary":
        if baseline+delta>1:
            raise HTTPException(422,"Базовая конверсия плюс MDE превышает 100%")
        effect=2*(math.asin(math.sqrt(baseline+delta))-math.asin(math.sqrt(baseline)))
    else:
        effect=delta/sd
    z=norm.isf(alpha/2)
    n=math.ceil(2*((z+norm.ppf(power))/effect)**2)
    shift=math.sqrt(sample/2)*effect
    return dict(required=max(2,n),power=float(norm.sf(z-shift)+norm.cdf(-z-shift)))


@router.post("/power")
def calculator(spec:Design):
    return power_plan(**spec.model_dump())


@router.get("/experiments")
def experiments():
    return read_tests(*snapshot())


@lru_cache(maxsize=2)
def read_tests(path,version):
    import numpy as np
    from .ab import check_ab_test,load_experiment
    from .db import get_engine,fetch_df
    engine=get_engine("sqlite:///"+path.as_posix())
    output=[]
    try:
        for eid in fetch_df(engine,"SELECT experiment_id FROM experiments ORDER BY rowid").experiment_id:
            meta,df=load_experiment(engine,eid)
            info=check_ab_test(engine,eid)
            if info.get("primary_metric") == "revenue_per_user_rub":
                info["primary_metric"] = "revenue_per_user_usd"
            series=fetch_df(engine,"""SELECT d.date,a.variant,count(DISTINCT d.user_id) n
              FROM daily_activity d JOIN ab_assignments a ON d.user_id=a.user_id
              WHERE a.experiment_id=:eid AND d.date BETWEEN :start AND :end
              GROUP BY d.date,a.variant ORDER BY d.date""",{"eid":eid,"start":meta["start_date"],"end":meta["end_date"]})
            timeline=series.pivot(index="date",columns="variant",values="n").fillna(0)
            groups=info["groups"]
            daily=[{"date":d,**{v:float(row.get(v,0))/groups[v] for v in groups}} for d,row in timeline.iterrows()]
            raw={v:df.loc[df.variant==v,"value"].fillna(0).to_numpy(float) for v in groups}
            control=raw["control"]
            binary=info["metric_type"]=="binary"
            if binary:
                bounds=[-.5,.5,1.5]
                labels=["Без события","Событие"]
            else:
                maximum=max(x.max() for x in raw.values())
                bounds=np.expm1(np.linspace(0,np.log1p(maximum),13))
                bounds[-1]=maximum
                labels=[f"{a:.1f}–{b:.1f}" for a,b in zip(bounds,bounds[1:])]
            dist={v:(np.histogram(arr,bins=bounds)[0]/len(arr)).tolist() for v,arr in raw.items()}
            design=dict(kind=info["metric_type"],baseline=float(control.mean()) if binary else .1,
                sd=float(control.std(ddof=1)),delta=float(meta["mde_abs"]),alpha=info["alpha"],
                sample=min(groups.values()))
            info.update(design=design,plan=power_plan(**design),daily=daily,distribution=dict(labels=labels,**dist),
                        **{k:meta[k] for k in ("hypothesis","start_date","end_date","guardrail_metric")})
            output.append(info)
    finally:
        engine.dispose()
    return output
