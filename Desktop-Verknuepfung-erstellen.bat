@echo off
setlocal
cd /d "%~dp0"

echo Erstelle Desktop-Verknuepfung fuer den SkyBlock Mining & Forging Tracker...

set "TARGET_PATH=%~dp0dist-desktop\SkyBlock Mining Tracker.exe"
set "ICON_PATH=%~dp0electron\assets\icon.ico"

if not exist "%TARGET_PATH%" (
    set "TARGET_PATH=%~dp0start.bat"
    set "ICON_PATH=%SystemRoot%\System32\SHELL32.dll,21"
) else if not exist "%ICON_PATH%" (
    set "ICON_PATH=%TARGET_PATH%,0"
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $lnk = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\SkyBlock Mining Tracker.lnk'); $lnk.TargetPath = '%TARGET_PATH%'; $lnk.WorkingDirectory = '%~dp0'; $lnk.Description = 'Hypixel SkyBlock Mining & Forging Tracker'; $lnk.IconLocation = '%ICON_PATH%'; $lnk.Save()"

if errorlevel 1 (
    echo [FEHLER] Verknuepfung konnte nicht erstellt werden.
) else (
    echo [OK] Desktop-Verknuepfung "SkyBlock Mining Tracker" wurde erstellt!
    echo      Ziel: %TARGET_PATH%
)
pause
