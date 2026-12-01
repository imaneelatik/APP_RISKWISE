@echo off
rem Launch the RISKWISE AI backend (FastAPI + Gemini).
setlocal
cd /d "%~dp0backend"

if not exist ".venv\Scripts\python.exe" (
  echo Backend virtual environment not found.
  echo Create it with:
  echo   python -m venv .venv
  echo   .venv\Scripts\python.exe -m pip install -r requirements.txt
  exit /b 1
)

if not exist ".env" (
  echo WARNING: backend\.env is missing. The API will start, but AI endpoints
  echo will return 503 until you create it from .env.example.
  echo.
)

".venv\Scripts\python.exe" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
