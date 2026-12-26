@echo off
chcp 65001 >nul
title Lang Vu Dai - Local Server (:5173)
cd /d "%~dp0"

echo ========================================================
echo   VU DAI KY AN: DEM CANH TU - LOCAL / LAN SERVER
echo ========================================================
echo.

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /R /C:"IPv4 Address"') do (
    set "LAN_IP=%%a"
    goto :got_ip
)
:got_ip
if defined LAN_IP set "LAN_IP=%LAN_IP: =%"

echo  - Link tren may nay : http://localhost:5173
if defined LAN_IP (
    echo  - Link dien thoai/LAN: http://%LAN_IP%:5173
)
echo  - Nhan Ctrl + C de tat server.
echo ========================================================
echo.

dotnet run --urls "http://0.0.0.0:5173"

echo.
echo Server da dung. Nhan phim bat ky de dong cua so...
pause >nul

