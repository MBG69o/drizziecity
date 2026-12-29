@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 22 LTS ou mais novo: https://nodejs.org & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" || (echo Atualize o Node.js para a versao 22.13 ou mais nova. & pause & exit /b 1)
call npm ci --omit=dev || (echo A instalacao falhou. & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
echo.
echo Instalado. Preencha o arquivo .env que vai abrir e salve.
notepad .env
call npm run verificar
pause
