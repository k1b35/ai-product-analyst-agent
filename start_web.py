"""Launch the local dashboard, reusing the server if already running."""
from pathlib import Path
import os
import threading
import time
import urllib.request
import webbrowser
import uvicorn

URL = "http://127.0.0.1:8765/"

def ready():
    try:
        with urllib.request.urlopen(URL+"api/status", timeout=.5) as r:
            return b'"configured"' in r.read(1024)
    except OSError:
        return False

def show():
    for _ in range(100):
        if ready():
            webbrowser.open(URL)
            return
        time.sleep(.3)

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    if ready():
        webbrowser.open(URL)
    else:
        print("Пульс ·",URL,"· Для остановки нажмите Ctrl+C")
        threading.Thread(target=show,daemon=True).start()
        uvicorn.run("pa_agent.webapp:app",host="127.0.0.1",port=8765,access_log=False)
