"""Validate chart specifications. Data always comes from the SQL guard."""
from html import escape
from hashlib import sha256
from base64 import b64encode
import json
import math
from . import ROOT

KINDS = ("line","bar","scatter","pie","histogram","boxplot","heatmap","funnel")


def prepare(result, title, kind, x, y, series="", unit=""):
    if kind not in KINDS:
        raise ValueError("Выберите один тип из "+", ".join(KINDS))
    if result.get("truncated") or len(result["rows"])>3000:
        raise ValueError("Слишком много строк. Агрегируйте до 3000 строк.")
    if not title.strip() or len(title)>180 or len(unit)>32:
        raise ValueError("Нужен короткий заголовок и единица измерения")
    if kind=="heatmap" and not series:
        raise ValueError("Для карты задайте series — столбец второй оси.")
    if kind in ("pie","funnel","histogram") and series:
        raise ValueError("Этот график не требует series. Сгруппируйте по X.")
    fields=list(dict.fromkeys([x,y]+([series] if series else [])))
    if any(k not in result["columns"] for k in fields):
        raise ValueError("Укажите имена столбцов результата SQL: "+str(result["columns"]))
    rows=[]
    seen=set()
    for r in result["rows"]:
        if any(r[k] is None or (isinstance(r[k],float) and not math.isfinite(r[k])) for k in fields):
            continue
        if not isinstance(r[y],(int,float)) or (kind=="scatter" and not isinstance(r[x],(int,float))):
            raise ValueError("Y должен быть числом, для scatter X тоже число")
        if any(len(str(r[k]))>120 for k in fields):
            raise ValueError("Сократите длину меток до 120 символов")
        if kind in ("pie","funnel") and r[y]<0:
            raise ValueError("Нужны неотрицательные значения")
        point=(str(r[x]),str(r[series]) if series else "")
        if kind not in ("scatter","histogram","boxplot") and point in seen:
            raise ValueError("Повторы X в одном ряду. Сгруппируйте данные в SQL.")
        seen.add(point)
        rows.append({k:r[k] for k in fields})
    if not rows:
        raise ValueError("Нет полных наблюдений для графика")
    if series and len({r[series] for r in rows}) > (60 if kind=="heatmap" else 15):
        raise ValueError("Слишком много рядов. Сократите число сегментов.")
    return dict(chart=dict(title=title,kind=kind,x=x,y=y,series=series,unit=unit),
                rows=rows,columns=fields,n_rows=len(rows),omitted=len(result["rows"])-len(rows))


def custom_blocks(actions):
    sections=[]
    for idx,a in enumerate(actions,1):
        r=a.get("result") or {}
        if a["tool"]!="build_chart" or not r.get("chart"):
            continue
        payload=escape(json.dumps(r, ensure_ascii=False))
        sections.append(f'<figure><h2>{escape(r["chart"]["title"])}</h2>'
                        f'<figcaption><a href="#step-{idx}">Шаг {idx}</a> · {r["n_rows"]} точек · '
                        f'Пропущено пустых строк: {r["omitted"]}</figcaption>'
                        f'<div class="dynamic" style="height:380px" data-spec="{payload}"></div></figure>')
    bundle=ROOT/"web/dist/offline.js"
    if not sections or not bundle.exists():
        return "", ""
    js=bundle.read_text(encoding="utf8").replace("</script",r"<\/script")
    digest=b64encode(sha256(js.encode()).digest()).decode()
    return "script-src 'sha256-"+digest+"';", "".join(sections)+"<script>"+js+"</script>"
