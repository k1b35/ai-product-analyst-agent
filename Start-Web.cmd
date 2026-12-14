@echo off
cd /d "%~dp0"
title Pulse - React + FastAPI
set PYTHONUTF8=1
".venv\Scripts\python.exe" start_web.py
if errorlevel 1 pause
