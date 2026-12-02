@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando dependencias...
  call npm install
)
echo Gerando o frontend...
call npm run build
start "" http://localhost:8777
call npm start
pause
