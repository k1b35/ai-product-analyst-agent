"""Offline presentation for analysis reports."""
from html import escape
import json
import re

import mistune
from .visuals import custom_blocks
from .charts import CSS, charts


class LocalHTML(mistune.HTMLRenderer):
    def image(self, text, url, title=None):
        return text

    def link(self, text, url, title=None):
        return text


def render_answer(answer):
    md = mistune.create_markdown(renderer=LocalHTML(escape=True), plugins=["table", "strikethrough"])
    fenced = re.fullmatch(r"\s*```(?:markdown|md)\s*\n(.*)\n```\s*", answer, re.S | re.I)
    if fenced:
        answer = fenced[1]
    body = md(answer or "Ответ пока не получен.")
    return body.replace("<table>", '<div class="grid" tabindex="0"><table>').replace("</table>", "</table></div>")


def preview(result):
    if not isinstance(result, dict) or not result.get("columns") or not result.get("rows"):
        return ""
    columns, rows = result["columns"], result["rows"]
    head = "".join(f"<th>{escape(str(c))}</th>" for c in columns)
    lines = []
    for row in rows[:30]:
        if not isinstance(row, dict):
            return ""
        cells = "".join(f"<td>{escape(str(row.get(c, '')))}</td>" for c in columns)
        lines.append(f"<tr>{cells}</tr>")
    note = "<small>Показаны первые 30 строк</small>" if len(rows) > 30 else ""
    return f'{note}<div class="grid" tabindex="0"><table><thead><tr>{head}</tr></thead><tbody>{"".join(lines)}</tbody></table></div>'


STYLE = """
*{box-sizing:border-box}
body{margin:0;color:#20374b;background:#f1f5f8;font:16px/1.65 "Segoe UI",Arial,sans-serif;overflow-wrap:anywhere}
main{width:min(1080px,94%);margin:32px auto 70px}
header{padding:26px 4%;background:#102f44;color:white;border-radius:18px 18px 0 0;border-top:5px solid #22b9a3}
header small{color:#94e7d9;letter-spacing:.13em;font-weight:700}
header h1{font-size:clamp(24px,4vw,34px);margin:8px 0;line-height:1.2}
header p{margin:12px 0 0;color:#e0ebf3;white-space:pre-wrap}
nav{display:flex;gap:12px 24px;flex-wrap:wrap;padding:14px 4%;border-bottom:1px solid #dfe8ed;background:white;font-size:14px}
a{color:#046b65;font-weight:600;text-underline-offset:4px}
article{padding:30px 4%;border-radius:0 0 18px 18px;background:white;box-shadow:0 8px 32px #13364909}
article>:first-child{margin-top:0}
h1,h2,h3{color:#102f44;line-height:1.32;letter-spacing:-.02em}
header h1{color:white}
article h1{font-size:28px;margin:22px 0 8px}
h2{font-size:22px;margin:32px 0 12px}
article h2:not(:first-child){border-top:1px solid #dce7ed;padding-top:24px}
article h1+h2:not(:first-child){border:0;padding-top:0;margin-top:18px}
article h2,article h3{color:#076960}
p{margin:10px 0 16px}
ul,ol{padding-left:1.5em}li{padding-left:5px;margin:8px 0}li::marker{color:#048475;font-weight:bold}
strong{color:#102f44}blockquote{margin:20px 0;padding:5px 20px;border-left:4px solid #159687;background:#effaf8}
.grid{overflow-x:auto;border:1px solid #d9e5ea;border-radius:12px;margin:20px 0 24px}
table{border-collapse:collapse;width:100%;font-size:15px;font-variant-numeric:tabular-nums}
th,td{padding:13px 18px;text-align:right;min-width:84px;overflow-wrap:normal;vertical-align:top}
th{background:#153d53;color:white;font-size:14px;letter-spacing:.025em}
td{border-top:1px solid #e0e9ee}
th:first-child,td:first-child{text-align:left;font-weight:650}
tbody tr:nth-child(even){background:#f4f8fa}
tbody tr:hover{background:#e0f6f0}
code,pre{font:14px/1.6 Consolas,monospace}
code{background:#eaf2f5;color:#175673;padding:2px 5px;border-radius:4px}
pre{white-space:pre-wrap;background:#f1f6f8;padding:16px;border-radius:8px}
pre code{padding:0;background:none}
details{background:white;border:1px solid #dde6eb;border-radius:12px;padding:14px 20px;margin:9px 0}
summary{cursor:pointer;white-space:pre-wrap}
summary small{color:#076960;font-variant-numeric:tabular-nums;margin-right:15px}
summary span{display:block;color:#476176;font-size:14px;margin-left:18px}
@media(max-width:600px){main{margin-top:10px}body{font-size:15px}h2{font-size:19px}td,th{padding:10px;min-width:65px}details{padding:12px}}
@media print{body{background:white}main{width:100%;margin:0}nav,details,#steps{display:none}header,article{box-shadow:none;padding:10px}header,header *,th{background:white!important;color:#142b3d!important}tr{break-inside:avoid}h2,h3{break-after:avoid}.grid{overflow:visible}td,th{min-width:0;padding:6px;overflow-wrap:anywhere}}
"""


def page(folder, state, task, answer, actions):
    cards = []
    count = 0
    for i, a in enumerate(actions, 1):
        count += a["tool"] in ("run_sql","build_chart")
        info = {"Параметры": a["params"]}
        if "result" in a:
            info["Результат"] = a["result"]
        data = escape(json.dumps(info, ensure_ascii=False, indent=2))
        cards.append(f"""<details id="step-{i}"><summary><small>{i:02} · {escape(a['time'])}</small><b>{escape(a['label'])}</b><span>{escape(a['status'])}</span></summary>
        {preview(a.get('result'))}<details><summary>Параметры и ответ инструмента</summary><pre>{data}</pre></details></details>""")
    csp, custom = custom_blocks(actions) if answer else ("","")
    stamp = escape(folder[:10])
    return f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; {csp}">
<title>{escape(state)} · {stamp}</title><style>{STYLE}{CSS}</style></head>
<body><main><header><small>ПРОДУКТОВАЯ АНАЛИТИКА &nbsp; / &nbsp; {stamp}</small>
<h1>{escape(state)}</h1><p>{escape(task)}</p></header>
<nav><a href="#steps">Действия агента ({len(cards)})</a><a href="queries.sql">SQL ({count})</a>
<a href="report.md">Исходный Markdown</a><a href="actions.json">Журнал JSON</a></nav>
{charts(actions)}{custom}<article>{render_answer(answer)}</article>
<h2 id="steps">Действия агента · {len(cards)}</h2>{''.join(cards)}</main></body></html>"""
