"""Interactive Windows launcher. Keep the key in memory unless .env is configured."""
import asyncio
import os
from pathlib import Path

from dotenv import load_dotenv
from pa_agent.agent import run_agent

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    load_dotenv(".env")
    if not os.getenv("NEURALDEEP_API_KEY"):
        key = input("Ключ NeuralDeep (ввод виден на экране): ").strip()
        while not key:
            key = input("Ключ не введён. Вставьте ключ NeuralDeep: ").strip()
        os.environ["NEURALDEEP_API_KEY"] = key
    task = input("Вопрос (Enter — проверить exp_onboarding_v2): ").strip()
    try:
        result = asyncio.run(run_agent(task or "Вызови check_ab_test для exp_onboarding_v2 и объясни результат для PM."))
        if os.name == "nt":
            try:
                os.startfile(result["report"])
            except OSError:
                print("Откройте report.html из папки отчёта.")
    except RuntimeError as exc:
        raise SystemExit(str(exc))
