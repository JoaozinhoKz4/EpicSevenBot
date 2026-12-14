@echo off
cd /d "%~dp0"
rem Sobe o banco (PostgreSQL), o backend e o site com o Docker Desktop.
if not exist .env (
  echo Criando o .env a partir do .env.example. Troque a senha do banco antes de publicar.
  copy .env.example .env >nul
)
docker compose up -d --build
if errorlevel 1 (
  echo Nao consegui subir o Docker. Abra o Docker Desktop e tente de novo.
  pause
  exit /b 1
)
for /f "tokens=2 delims==" %%p in ('findstr /b "WEB_PORT=" .env') do set WEB_PORT=%%p
if "%WEB_PORT%"=="" set WEB_PORT=8080
start "" http://localhost:%WEB_PORT%
