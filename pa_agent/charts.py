"""Self-contained SVG charts based only on complete SQL results."""
from datetime import date
from html import escape
import math

PALETTE = ("#007d70", "#365cc7", "#bc580d", "#8647ac", "#ae365c", "#476173")
NAMES = {"android": "Android", "ios": "iOS", "web": "Web"}
DAYS = ("d1", "d3", "d7")
CSS = """
figure{margin:0 0 18px;background:white;padding:24px 4%;border:1px solid #dce6ec;border-radius:16px;break-inside:avoid}
nav+figure{margin-top:18px}
figure h2{margin:0 0 5px}figcaption{font-size:14px;color:#496176}
.keys{display:flex;flex-wrap:wrap;gap:10px 25px;margin:14px 0 4px;font-size:14px;font-weight:600}
.plot{overflow:auto}.plot svg{display:block;width:100%;min-width:680px;font:14px "Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
.plot circle:hover{stroke:#102f44;stroke-width:2;r:6px}.plot rect:hover{opacity:.77}
@media print{.plot svg{min-width:0}.plot{overflow:visible}}
"""


def fmt(v, percent):
    if percent:
        return f"{v:.1%}".replace(".", ",")
    return f"{v:,.0f}".replace(",", " ")


def text(x, y, s, anchor="middle", color="#4c6476"):
    return f'<text x="{x:.2f}" y="{y:.2f}" text-anchor="{anchor}" fill="{color}">{escape(s)}</text>'


def chart(title, note, platforms, values, axis, step, percent=False, bars=False):
    colors = {p: PALETTE[list(NAMES).index(p)] for p in platforms if p in NAMES}
    available = iter(c for c in PALETTE if c not in colors.values())
    for p in platforms:
        if p not in colors:
            colors[p] = next(available)
    legend = "".join(f'<div><svg width="14" height="12"><circle cx="6" cy="6" r="5" fill="{colors[p]}"/></svg> {escape(NAMES.get(p,p))}</div>'
                     for p in platforms)
    peak = max(values.values())
    tick = 0.25 if percent else max(1, math.ceil(peak / 4))
    if not percent:
        unit = 10 ** max(0, len(str(tick))-2)
        tick = math.ceil(tick / unit) * unit
    def height(v):
        return v * 60 / tick
    parts = []
    for i in range(5):
        y = 275 - i * 60
        parts += [f'<path d="M80 {y}H912" stroke="#dbe5eb"/>', text(70, y+5, fmt(i*tick, percent), "end")]
    if bars:
        width = min(56, 220 / len(platforms)-7)
        for j, day in enumerate(axis):
            center = 80 + (j+.5)*832/len(axis)
            parts.append(text(center,304,day.upper()))
            for k, p in enumerate(platforms):
                v = values.get((day,p))
                if v is None:
                    continue
                x = center + (k-(len(platforms)-1)/2)*(width+7)
                y = 275-height(v)
                label = fmt(v,True)
                parts.append(f'<rect x="{x-width/2}" y="{y}" width="{width}" height="{height(v)}" fill="{colors[p]}" rx="4"><title>{escape(p)} · {day.upper()} · {label}</title></rect>')
                if width >= 43:
                    parts.append(text(x,y-8,label,color=colors[p]))
    else:
        span = (axis[-1]-axis[0]).days
        def pos(day):
            return 80 + 832*(day-axis[0]).days/span
        prev = -100
        for day in axis:
            x = pos(day)
            if day == axis[-1] or (x-prev >= 92 and x < 825):
                parts.append(text(x,304,day.strftime("%d.%m")))
                prev = x
        for p in platforms:
            points, path, last = [], [], None
            for d in axis:
                if (d,p) not in values:
                    last = None
                    continue
                v = values[d,p]
                x,y = pos(d), 275-height(v)
                op = "L" if last and (percent or (d-last).days == 1) else "M"
                path.append(f"{op}{x:.2f} {y:.2f}")
                last = d
                tip = f"{NAMES.get(p,p)} · {d:%d.%m.%Y} · {fmt(v,percent)}"
                points.append(f'<circle cx="{x}" cy="{y}" r="3.6" fill="{colors[p]}" stroke="white"><title>{escape(tip)}</title></circle>')
            parts.append(f'<path d="{" ".join(path)}" fill="none" stroke="{colors[p]}" stroke-width="3" stroke-linejoin="round"/>')
            parts.extend(points)
    return f"""<figure><h2>{escape(title)}</h2><figcaption>{escape(note)} · <a href="#step-{step}">Источник · шаг {step}</a></figcaption>
    <div class="keys">{legend}</div><div class="plot" tabindex="0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 950 320" role="img" aria-label="{escape(title)}">{"".join(parts)}</svg></div></figure>"""


def select_series(actions):
    selected = {}
    for i, a in enumerate(actions, 1):
        r = a.get("result")
        if a["tool"] != "run_sql" or not isinstance(r,dict) or r.get("truncated") or r.get("error"):
            continue
        rows = r.get("rows")
        if not rows or not isinstance(rows,list) or not all(isinstance(row,dict) for row in rows):
            continue
        rows = [{str(k).lower():v for k,v in row.items()} for row in rows]
        try:
            platforms = sorted({x["platform"].strip().lower() for x in rows})
            if not 1 <= len(platforms) <= 6 or "" in platforms:
                continue
            for field in ("dau", *DAYS):
                if field not in rows[0]:
                    continue
                date_key = "date" if field == "dau" else "cohort_date" if "cohort_date" in rows[0] else "date"
                dated = date_key in rows[0]
                if not dated and field == "dau":
                    continue
                data = {}
                for x in rows:
                    if x[field] is None:
                        continue
                    key = (date.fromisoformat(x[date_key][:10]) if dated else field, x["platform"].strip().lower())
                    value = float(x[field])
                    if key in data or not 0 <= value <= (1e12 if field == "dau" else 1):
                        break
                    data[key] = value
                else:
                    axis = sorted({k[0] for k in data})
                    if dated and len(axis) >= 2:
                        if len(axis) >= len(selected.get(field, ([],))[0]):
                            selected[field] = axis, platforms, data, i
                    elif not dated and data:
                        if selected.get("bars", (None,None,None,None))[3] != i:
                            selected["bars"] = [], platforms, {}, i
                        selected["bars"][0].append(field)
                        selected["bars"][2].update(data)
        except (KeyError, TypeError, AttributeError, ValueError, OverflowError):
            continue
    return selected


def charts(actions):
    selected = select_series(actions)
    result = []
    for field in ("dau","bars",*DAYS):
        if field not in selected:
            continue
        axis, platforms, data, i = selected[field]
        if field == "bars":
            note = "Доля вернувшихся пользователей"
            query = actions[i-1]["params"].get("sql","").lower()
            if all(f"date(b.first_date,'+{n} day')" in query for n in (1,3,7)) and "between date(b.first_date,'+1 day')" in query:
                note += " · D1 — следующий день, D3 — дни 1–3, D7 — дни 1–7"
            result.append(chart("Retention по платформам",note,platforms,data,axis,i,True,True))
        else:
            title = "DAU по платформам" if field=="dau" else f"Retention {field.upper()} по датам когорт"
            note = ("Активные пользователи в день" if field=="dau" else "Доля вернувшихся") + f" · {axis[0]:%d.%m.%Y} — {axis[-1]:%d.%m.%Y}"
            result.append(chart(title,note,platforms,data,axis,i,field!="dau"))
    return "".join(result)
