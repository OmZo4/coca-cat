@echo off
title Installing Coca Cat
echo.
echo   Getting your cat ready... please wait a moment
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "[Net.ServicePointManager]::SecurityProtocol='Tls12';" ^
  "$r = Invoke-RestMethod 'https://api.github.com/repos/OmZo4/coca-cat/releases/latest';" ^
  "$a = $r.assets | Where-Object { $_.name -like '*Setup*.exe' } | Select-Object -First 1;" ^
  "$out = Join-Path $env:TEMP $a.name;" ^
  "Invoke-WebRequest $a.browser_download_url -OutFile $out -UseBasicParsing;" ^
  "Unblock-File $out;" ^
  "Start-Process $out"
if errorlevel 1 (
  echo.
  echo   Something went wrong. Check the internet and try again.
  pause
  exit /b 1
)
echo   Done! Coca will appear on your screen in a few seconds.
timeout /t 5 >nul
