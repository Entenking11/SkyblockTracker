@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title SkyBlock Mining ^& Forging Tracker

echo ==================================================
echo   Hypixel SkyBlock Mining ^& Forging Tracker
echo ==================================================
echo.

:: Pruefen, ob der Tracker-Server bereits auf Port 3001 laeuft
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:3001/api/health' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel% equ 0 (
    echo [OK] Tracker laeuft bereits auf http://localhost:3001
    echo Oeffne App im Browser...
    start "" "http://localhost:3001"
    timeout /t 2 >nul
    exit /b 0
)

:: Node.js im PATH pruefen oder Standardpfade ergaenzen
where node >nul 2>nul
if errorlevel 1 (
    if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
        set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
    ) else if exist "C:\Program Files\nodejs\node.exe" (
        set "PATH=C:\Program Files\nodejs;%PATH%"
    )
)

where node >nul 2>nul
if errorlevel 1 (
    echo [FEHLER] Node.js wurde nicht gefunden!
    echo Bitte installiere Node.js LTS ^(z. B. via https://nodejs.org/^) und starte start.bat erneut.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Node.js %NODE_VER% gefunden.

:: Abhaengigkeiten installieren, falls node_modules fehlt
if not exist "node_modules" (
    echo.
    echo [1/3] Installiere Abhaengigkeiten...
    call npm install
    if errorlevel 1 (
        echo [FEHLER] npm install ist fehlgeschlagen.
        pause
        exit /b 1
    )
)

:: Produktions-Build erstellen, falls dist fehlt
if not exist "server\dist\index.js" goto :dobuild
if not exist "client\dist\index.html" goto :dobuild
goto :startserver

:dobuild
echo.
echo [2/3] Erstelle Build ^(shared, server, client^)...
call npm run build
if errorlevel 1 (
    echo [FEHLER] Build ist fehlgeschlagen.
    pause
    exit /b 1
)

:startserver
echo.
echo [3/3] Starte Tracker-Server auf http://localhost:3001 ...
echo       Dieses Fenster geoeffnet lassen, solange du den Tracker nutzt.
echo       Zum Beenden einfach dieses Fenster schliessen oder Strg+C druecken.
echo.

:: Browser im Hintergrund oeffnen, sobald /api/health antwortet
start "" powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:3001/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { Start-Process 'http://localhost:3001'; break } } catch {}; Start-Sleep -Milliseconds 500 }"

set "PORT=3001"
node server\dist\index.js
pause
