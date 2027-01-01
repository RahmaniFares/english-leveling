@echo off
rem start.cmd         : jeu sur http://localhost:5085
rem start.cmd mobile  : aussi accessible depuis un telephone sur le meme Wi-Fi
setlocal
cd /d "%~dp0"
if not exist frontend\node_modules (
  pushd frontend & call npm ci & popd
)
pushd frontend
call npm run build || (popd & exit /b 1)
popd
set "URLS=http://localhost:5085"
if /i "%~1"=="mobile" (
  set "URLS=http://0.0.0.0:5085"
  echo.
  echo Sur le telephone, ouvre http://ADRESSE:5085 avec une de ces adresses :
  ipconfig | findstr /c:"IPv4"
  echo.
)
cd backend\src\EnglishLeveling.Api
dotnet run --no-launch-profile -- --Urls "%URLS%" || pause
