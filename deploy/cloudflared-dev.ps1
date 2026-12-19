<#
.SYNOPSIS
  Start quick HTTPS Cloudflare Tunnels for Trinetra local phone-camera & WebAuthn demos.
.DESCRIPTION
  Phones require HTTPS (secure context) for navigator.mediaDevices.getUserMedia() and WebAuthn.
  Run npm run dev in one terminal, then run this script after installing cloudflared:
    winget install --id Cloudflare.cloudflared
#>

$ErrorActionPreference = "Stop"

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host "cloudflared is not installed. Install via: winget install --id Cloudflare.cloudflared" -ForegroundColor Yellow
    exit 1
}

Write-Host "Opening quick HTTPS tunnels for Trinetra Client (:5173) and Verification Server (:4000)..." -ForegroundColor Cyan
Write-Host "Tip: Set ALLOWED_ORIGINS / WEBAUTHN_ORIGIN in .env to the printed https://*.trycloudflare.com client URL." -ForegroundColor Gray

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cloudflared tunnel --url http://localhost:5173"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cloudflared tunnel --url http://localhost:4000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cloudflared tunnel --url http://localhost:4001"
