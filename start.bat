@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -c "import sympy, mpmath" >nul 2>&1
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m ensurepip || goto fail
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
)
".venv\Scripts\python.exe" app.py %*
if not errorlevel 1 exit /b 0
:fail
pause
exit /b 1
