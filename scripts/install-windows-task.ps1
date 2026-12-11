param(
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$TaskName = 'BEST-IA-Vercel-AutoUpdater'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$AgentScript = Join-Path $PSScriptRoot 'auto-updater-agent.js'

if ($Uninstall) {
    Write-Host "[BEST-IA] Removing Windows Scheduled Task '$TaskName'..." -ForegroundColor Yellow
    try {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction Stop
        Write-Host "[BEST-IA] Scheduled Task '$TaskName' removed successfully." -ForegroundColor Green
    } catch {
        & schtasks.exe /Delete /TN $TaskName /F 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[BEST-IA] Scheduled Task '$TaskName' removed via schtasks." -ForegroundColor Green
        } else {
            Write-Host "[BEST-IA] Scheduled Task '$TaskName' was not installed." -ForegroundColor Cyan
        }
    }
    exit 0
}

if (-not (Test-Path $AgentScript)) {
    throw "Auto-updater script not found at: $AgentScript"
}

$NodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $NodeCmd) {
    $NodeCmd = Get-Command node -ErrorAction Stop
}
$NodePath = $NodeCmd.Source

Write-Host "[BEST-IA] Installing Windows Scheduled Task '$TaskName' (every 20 minutes, CurrentUser, no admin required)..." -ForegroundColor Cyan

$Action = New-ScheduledTaskAction `
    -Execute $NodePath `
    -Argument "`"$AgentScript`" --once" `
    -WorkingDirectory $ProjectRoot

$Trigger = New-ScheduledTaskTrigger `
    -Once `
    -At (Get-Date).AddMinutes(1) `
    -RepetitionInterval (New-TimeSpan -Minutes 20)

$Principal = New-ScheduledTaskPrincipal `
    -UserId $env:USERNAME `
    -LogonType Interactive `
    -RunLevel Limited

$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 5)

try {
    Register-ScheduledTask `
        -TaskName $TaskName `
        -Description 'BEST-IA 20-Minute Autonomous Vercel Auto-Updater & Acapulco Live News Verifier' `
        -Action $Action `
        -Trigger $Trigger `
        -Principal $Principal `
        -Settings $Settings `
        -Force | Out-Null
    Write-Host "[BEST-IA] Scheduled Task '$TaskName' installed successfully!" -ForegroundColor Green
    Write-Host "          Runs every 20 minutes: $NodePath `"$AgentScript`" --once" -ForegroundColor Gray
    Write-Host "          To uninstall: powershell -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Uninstall" -ForegroundColor Gray
} catch {
    Write-Host "[BEST-IA] Falling back to schtasks.exe..." -ForegroundColor Yellow
    $TaskCmd = "`"$NodePath`" `"$AgentScript`" --once"
    & schtasks.exe /Create /TN $TaskName /TR $TaskCmd /SC MINUTE /MO 20 /F
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to register scheduled task '$TaskName'."
    }
    Write-Host "[BEST-IA] Scheduled Task '$TaskName' installed via schtasks!" -ForegroundColor Green
}
