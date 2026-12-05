@echo off
chcp 65001 >nul
cd /d "%~dp0"
call gradlew.bat build
if errorlevel 1 (
  echo.
  echo Derleme basarisiz. Hata metnini ATEMINGO ekibine gonderin.
  pause
  exit /b 1
)
if not exist "..\src-tauri\mods" mkdir "..\src-tauri\mods"
copy /Y "build\libs\atemingo-brand-1.0.0.jar" "..\src-tauri\mods\atemingo-brand.jar"
echo.
echo Tamam: mod launcher klasorune kopyalandi.
pause
