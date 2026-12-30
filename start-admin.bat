@echo off
setlocal
cd /d "%~dp0"
set VILLAGE_MONITOR=1
set WRANGLER_SEND_METRICS=false
if not exist Tools\monitor\node_modules\.bin\wrangler.cmd (
  call npm.cmd ci --prefix Tools\monitor --ignore-scripts || exit /b 1
)
node Tools\build-cloudflare-dist.mjs || exit /b 1
cd Tools\monitor
call node_modules\.bin\wrangler.cmd d1 execute DB --local --file=schema.sql || exit /b 1
echo Game: http://127.0.0.1:8791/
echo Admin requires HTTPS and Cloudflare Access. Local HTTP access is disabled.
call node_modules\.bin\wrangler.cmd dev --local --ip 127.0.0.1 --port 8791
