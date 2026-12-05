@echo off
chcp 65001 >nul
title AtemingoLauncher
cd /d "%~dp0"

where node >nul 2>nul || (echo [HATA] Node.js kurulu degil. https://nodejs.org adresinden kurun. & pause & exit /b 1)
where cargo >nul 2>nul || (echo [HATA] Rust kurulu degil. https://rustup.rs adresinden kurun. & pause & exit /b 1)

if not exist node_modules (
  echo Bagimliliklar kuruluyor, bu islem bir kez yapilir...
  call npm install || (echo [HATA] npm install basarisiz. & pause & exit /b 1)
)

call npm run tauri dev
pause
