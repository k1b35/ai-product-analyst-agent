from pa_agent.charts import charts
import xml.etree.ElementTree as ET


def sql(rows, truncated=False):
    return {"tool":"run_sql","params":{},"result":{"rows":rows,"truncated":truncated}}


def test_dau():
    rows = [{"date":f"2026-12-{i:02}","platform":"<android>","dau":i} for i in (1,2,4)]
    html = charts([sql(rows),sql(rows[:2])])
    assert "04.12.2026" in html and "<android>" not in html
    assert "L" in html and html.count("M912") == 1
    ET.fromstring(html)
    assert not charts([sql(rows, True)])
    assert not charts([sql(rows+rows)])


def test_retention():
    row = {"platform":"ios","d1":.2,"d3":.4,"d7":.55}
    html = charts([sql([row])])
    assert html.count("<rect ") == 3 and "55,0%" in html
    assert not charts([sql([{"platform":"ios","d1":25}])])
    series = [dict(row,cohort_date=f"2026-11-0{i}") for i in (1,2,3)]
    series[2]["d7"] = None
    html = charts([sql(series)])
    assert html.count("<figure>") == 3 and html.count("<circle cx=")==11
