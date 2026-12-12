@echo off
echo [PPM MODULAR - STABLE MODE] Menghidupkan layanan dengan jeda stabilitas...

:: Pastikan PM2 mati hanya jika pm2 memang terpasang (hindari prompt interaktif npx!)
where pm2 >nul 2>&1
if %errorlevel%==0 (
    call pm2 delete all >nul 2>&1
)

:: Bersihkan proses Node.js lama (zombie dari sesi sebelumnya)
:: [SURGICAL CLEANUP] Mematikan hanya proses yang menduduki port aplikasi ini (5001-5005, 3000, 6001, 5173)
echo [CLEANUP] Melakukan 'Surgical Strike' pada port yang terpakai...
powershell -NoProfile -Command "5001,5002,5003,5004,5005,3000,6001,5173 | ForEach-Object { $p = Get-NetTCPConnection -LocalPort $_ -ErrorAction SilentlyContinue; if($p) { $p | Where-Object { $_.OwningProcess -gt 4 } | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } } }"
echo [CLEANUP] Port dibersihkan. Memulai layanan dalam 2 detik...
timeout /t 2 /nobreak >nul

cd /d "%~dp0Backend"

call npx.cmd concurrently -n "AUTH,SURAT,PERF,PLAN,SYS,FRONT,NX-BK,NX-FT" ^
  -c "blue,green,magenta,cyan,yellow,white,red,gray" ^
  "npm.cmd run dev:auth" ^
  "npm.cmd run dev:surat" ^
  "npm.cmd run dev:performance" ^
  "npm.cmd run dev:planning" ^
  "npm.cmd run dev:system" ^
  "cd ../Frontend && npm.cmd run dev" ^
  "cd ../../nayaxaAI/Backend && npm.cmd run dev" ^
  "cd ../../nayaxaAI/Frontend && npm.cmd run dev"

echo.
pause
