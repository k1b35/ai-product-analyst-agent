"""Local run history for interactive sessions."""
import json
import os
import re
from datetime import datetime
from .report_page import page
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "reports"
LABEL = dict(build_chart="График", describe_schema="Схема базы", run_sql="SQL-запрос", run_monitor="Мониторинг метрик",
             check_ab_test="Проверка A/B", render_report="Подготовка отчёта", send_alert="Уведомление",
             list_files="Список файлов", read_file="Чтение файла", write_file="Запись файла",
             add_hypothesis="Новая гипотеза", update_hypothesis="Обновление гипотезы",
             list_hypotheses="Реестр гипотез", run_pipeline="Запуск пайплайна",
             propose_prod_action="Запрос согласования", check_approval="Проверка согласования")


def clean(text):
    for name in ("NEURALDEEP_API_KEY", "TELEGRAM_BOT_TOKEN", "PA_DB_URL"):
        secret = os.getenv(name)
        if secret:
            text = text.replace(secret, "[скрыто]")
    return re.sub(r"sk-[A-Za-z0-9_-]{12,}", "[скрыто]", text)


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


def summary(result):
    if "error" in result:
        return "Ошибка — " + str(result["error"])
    if "verdict" in result:
        return result["verdict"] + " · " + result.get("reason", "")
    if "n_rows" in result:
        return f'Строк получено — {result["n_rows"]}'
    for key in ("tables", "hypotheses", "files", "metrics"):
        if key in result:
            return f"Количество — {len(result[key])}"
    return str(result.get("status") or "Выполнено")


class History:
    def __init__(self, task, folder=None):
        self.path = folder or ROOT / datetime.now().strftime("%Y-%m-%d_%H-%M-%S_%f")
        self.path.mkdir(parents=True, exist_ok=False)
        self.task = clean(task)
        self.actions = []
        self.write("question.txt", self.task)
        self.save("В работе", "")
        print("Папка отчёта —", self.path, flush=True)

    def write(self, name, text):
        (self.path / name).write_text(text, encoding="utf-8")

    def begin(self, fn):
        try:
            args = json.loads(clean(fn.arguments))
        except (ValueError, TypeError):
            args = {}
        if not isinstance(args, dict):
            args = {}
        name = clean(fn.name)
        title = LABEL.get(name, "Неизвестный инструмент")
        detail = next((args[k] for k in ("experiment_id", "name", "path", "title", "sql") if args.get(k)), "")
        row = dict(time=datetime.now().strftime("%H:%M:%S"), tool=name, params=args,
                   label=title + (" · " + str(detail) if detail else ""), status="В работе")
        self.actions.append(row)
        print(f'[{row["time"]}] {len(self.actions)}. {row["label"]}', flush=True)
        self.save("В работе", "")

    def end(self, raw):
        result = json.loads(clean(raw))
        row = self.actions[-1]
        row.update(result=result, status=summary(result))
        print("   →", row["status"][:240], flush=True)
        self.save("В работе", "")

    def save(self, state, answer):
        answer = clean(answer)
        self.write("actions.json", dump(self.actions))
        sql = [f"-- {a['time']} · {a['status'].splitlines()[0][:70]}\n{a['params']['sql']}"
               for a in self.actions if a["tool"] in ("run_sql","build_chart") and "sql" in a["params"]]
        self.write("queries.sql", "\n\n".join(sql))
        self.write("report.md", f"# {state}\n\n{answer}\n\n## Вопрос\n\n{self.task}\n")
        self.write("report.html", page(self.path.name, state, self.task, answer, self.actions))
