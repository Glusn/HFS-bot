# Heiki's Gateway Guardian
# Ensures both OpenClaw Gateway and the Polymarket Bot stay alive

$GatewayCmd = "openclaw gateway start --port 18789"
$BotScript = "D:\Openclaw\.openclaw\workspace\Polymarket\shadow_mode.js"
$LogFile = "D:\Openclaw\.openclaw\workspace\Polymarket\guardian.log"

Write-Host "--- HEIKI GUARDIAN ACTIVATED ---"
Write-Output "$(Get-Date): Guardian started. Watching Gateway and Bot..." | Out-File -Append $LogFile

while($true) {
    # 1. Check OpenClaw Gateway
    $GatewayProcess = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*gateway*" }
    if (-not $GatewayProcess) {
        Write-Host "$(Get-Date): GATEWAY DOWN! Restarting..." -ForegroundColor Red
        Write-Output "$(Get-Date): Gateway down, restarting" | Out-File -Append $LogFile
        Start-Process pwsh -ArgumentList "-Command $GatewayCmd" -WindowStyle Hidden
    }

    # 2. Check Polymarket Bot
    $BotProcess = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*shadow_mode.js*" }
    if (-not $BotProcess) {
        Write-Host "$(Get-Date): BOT DOWN! Restarting..." -ForegroundColor Yellow
        Write-Output "$(Get-Date): Bot down, restarting" | Out-File -Append $LogFile
        Start-Process node -ArgumentList $BotScript -WorkingDirectory "D:\Openclaw\.openclaw\workspace\Polymarket" -WindowStyle Hidden
    }
    
    Start-Sleep -Seconds 10
}
