# Polymarket HFS Bot Auto-Restart Script
# Prevents the bot from staying down if it crashes

$BotScript = "D:\Openclaw\.openclaw\workspace\Polymarket\shadow_mode.js"
$LogFile = "D:\Openclaw\.openclaw\workspace\Polymarket\watchdog.log"

Write-Host "--- HEIKI BOT WATCHDOG ACTIVATED ---"
Write-Output "$(Get-Date): Watchdog started" | Out-File -Append $LogFile

while($true) {
    # Check if a node process is running shadow_mode.js
    $Process = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*shadow_mode.js*" }
    
    if (-not $Process) {
        Write-Host "$(Get-Date): Bot is down! Restarting..." -ForegroundColor Red
        Write-Output "$(Get-Date): Bot down, restarting" | Out-File -Append $LogFile
        
        # Start the bot in a new process so it doesn't block the watchdog
        Start-Process node -ArgumentList $BotScript -WorkingDirectory "D:\Openclaw\.openclaw\workspace\Polymarket" -WindowStyle Hidden
    }
    
    # Check every 10 seconds
    Start-Sleep -Seconds 10
}
