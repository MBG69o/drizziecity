@echo off
rem Cria o servico do Windows com NSSM: liga junto com a maquina e reinicia se cair.
cd /d "%~dp0"
net session >nul 2>nul || (echo Clique com o botao direito e escolha "Executar como administrador". & pause & exit /b 1)
where nssm >nul 2>nul || (echo NSSM nao encontrado. Coloque o nssm.exe nesta pasta ou em C:\Windows. & pause & exit /b 1)
node scripts\verificar.js || (echo Corrija o .env antes de ligar. & pause & exit /b 1)
for /f "delims=" %%N in ('where node') do if not defined NODEEXE set "NODEEXE=%%N"
if not exist logs mkdir logs
nssm stop DrizzieAgente >nul 2>nul
nssm remove DrizzieAgente confirm >nul 2>nul
nssm install DrizzieAgente "%NODEEXE%" "src\index.js" || (echo Nao foi possivel criar o servico. & pause & exit /b 1)
nssm set DrizzieAgente AppDirectory "%CD%"
nssm set DrizzieAgente Start SERVICE_AUTO_START
nssm set DrizzieAgente AppExit Default Restart
nssm set DrizzieAgente AppRestartDelay 5000
nssm set DrizzieAgente AppStdout "%CD%\logs\agente.log"
nssm set DrizzieAgente AppStderr "%CD%\logs\agente.log"
nssm set DrizzieAgente AppRotateFiles 1
nssm set DrizzieAgente AppRotateBytes 5000000
nssm start DrizzieAgente
echo.
echo Pronto. Abra http://localhost:3100/saude para conferir.
pause
