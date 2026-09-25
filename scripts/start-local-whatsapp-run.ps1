# Starts the WhatsApp local test stack FULLY DETACHED so it keeps running after
# the invoking shell exits: backend (tsx server.ts) + localtunnel public URL.
# Run via WMI so it has no console and survives the caller:
#   Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine='powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "D:\Projects\Agents\scripts\start-local-whatsapp-run.ps1"'}
#
# Logs + PIDs are written under %TEMP%\opencode\wa-*.log and wa-run.pids
$ErrorActionPreference = "Continue"
$port = 4000
$tmp = Join-Path $env:TEMP "opencode"
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

# Kill anything stale on the port
Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 800

$backendDir = "D:\Projects\Agents\backend"
$tsx = "D:\Projects\Agents\node_modules\tsx\dist\cli.mjs"

$blog = Join-Path $tmp "wa-backend.log"
$berr = Join-Path $tmp "wa-backend.err.log"
$bp = Start-Process -FilePath "node.exe" -ArgumentList @($tsx, "server.ts") `
  -WorkingDirectory $backendDir -WindowStyle Hidden `
  -RedirectStandardOutput $blog -RedirectStandardError $berr -PassThru

$tlog = Join-Path $tmp "wa-tunnel.log"
$terr = Join-Path $tmp "wa-tunnel.err.log"
$tp = Start-Process -FilePath "npx.cmd" -ArgumentList @("--yes", "localtunnel", "--port", "$port") `
  -WorkingDirectory $backendDir -WindowStyle Hidden `
  -RedirectStandardOutput $tlog -RedirectStandardError $terr -PassThru

Set-Content -Path (Join-Path $tmp "wa-run.pids") -Value "backend=$($bp.Id)`ntunnel=$($tp.Id)"
Set-Content -Path (Join-Path $tmp "wa-started.txt") -Value (Get-Date -Format o)