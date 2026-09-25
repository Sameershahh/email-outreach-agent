# Starts ONLY a Cloudflare quick tunnel to the local backend (port 4000),
# fully detached, with logs so the public URL can be read afterwards.
# Launch via WMI (no console) so it survives the caller:
#   Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine='powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "D:\Projects\Agents\scripts\start-tunnel.ps1"'}
$ErrorActionPreference = "SilentlyContinue"
$tmp = Join-Path $env:TEMP "opencode"
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
# Prefer the user's installed copy (Program Files), fall back to temp/toolkit.
$candidates = @(
  "C:\Program Files (x86)\cloudflared\cloudflared.exe",
  "C:\Program Files\cloudflared\cloudflared.exe",
  (Join-Path $env:TEMP "opencode\cloudflared2.exe"),
  (Join-Path $env:TEMP "opencode\cloudflared.exe")
)
$exe = $null
foreach ($c in $candidates) { if (Test-Path -LiteralPath $c) { $exe = $c; break } }
if (-not $exe) {
  Set-Content -Path (Join-Path $tmp "wa-tunnel2.err.log") -Value "cloudflared.exe not found"
  exit 1
}

$tlog = Join-Path $tmp "wa-tunnel2.log"
$terr = Join-Path $tmp "wa-tunnel2.err.log"
Remove-Item -LiteralPath $tlog, $terr -ErrorAction SilentlyContinue

$t = Start-Process -FilePath $exe -ArgumentList @("tunnel", "--url", "http://localhost:4000", "--no-autoupdate", "--logfile", (Join-Path $tmp "wa-tunnel2-cf.log")) `
  -WindowStyle Hidden -RedirectStandardOutput $tlog -RedirectStandardError $terr -PassThru
Set-Content -Path (Join-Path $tmp "wa-tunnel2.pid") -Value "$($t.Id)"