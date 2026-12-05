@echo off
chcp 65001 >nul
title AtemingoLauncher - Derleme
cd /d "%~dp0"

where node >nul 2>nul || (echo [HATA] Node.js kurulu degil. & pause & exit /b 1)
where cargo >nul 2>nul || (echo [HATA] Rust kurulu degil. & pause & exit /b 1)
where java >nul 2>nul || (echo [HATA] JDK 21 veya ustu kurulu degil. & pause & exit /b 1)

if not exist node_modules (
  call npm install || (echo [HATA] npm install basarisiz. & pause & exit /b 1)
)

pushd "%~dp0atemingo-brand"
rem Yari kalan eski Gradle/Loom kilidi cache'i gecersiz kilar; once temizle.
set "LOOMCACHE=%USERPROFILE%\.gradle\caches\fabric-loom"
if exist "%LOOMCACHE%" for %%L in ("%LOOMCACHE%\.*.lock") do (
  findstr /C:"disowned" "%%~fL" >nul 2>nul && del /Q "%%~fL" >nul 2>nul
)
call gradlew.bat build
if errorlevel 1 (
  echo.
  echo [UYARI] Oyun modu ilk denemede derlenemedi ^(gecici ag hatasi^). Yeniden deniyorum...
  call gradlew.bat --stop >nul 2>nul
  if exist "%LOOMCACHE%" for %%L in ("%LOOMCACHE%\.*.lock") do del /Q "%%~fL" >nul 2>nul
  call gradlew.bat build
)
if errorlevel 1 (
  popd
  echo [HATA] ATEMINGO oyun modu derlenemedi.
  pause
  exit /b 1
)
if not exist "..\src-tauri\mods" mkdir "..\src-tauri\mods"
copy /Y "build\libs\atemingo-brand-1.0.0.jar" "..\src-tauri\mods\atemingo-brand.jar" >nul
if errorlevel 1 (
  popd
  echo [HATA] Oyun modu launcher'a kopyalanamadi.
  pause
  exit /b 1
)
popd

call npm run tauri build
if errorlevel 1 (
  echo [HATA] Launcher derlenemedi.
  pause
  exit /b 1
)
echo.
echo Kurulum dosyasi: src-tauri\target\release\bundle\nsis\
pause
