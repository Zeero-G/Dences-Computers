param([string]$OneDriveDirectory)

$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$taskName = 'Dences database backup'

try {
    if (-not (Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue)) {
        throw 'Run this installer on the Windows laptop.'
    }
    if (-not $OneDriveDirectory) {
        $OneDriveDirectory = @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial) |
            Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) } |
            Select-Object -First 1
    }
    if (-not $OneDriveDirectory -or -not (Test-Path -LiteralPath $OneDriveDirectory -PathType Container)) {
        throw 'Sign into the OneDrive app first, then run this installer again. A custom OneDrive folder can be supplied with -OneDriveDirectory.'
    }
    $backupDirectory = Join-Path $OneDriveDirectory 'Dences Backups'
    $backupScript = Join-Path $PSScriptRoot 'backup-windows.ps1'
    if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory '.env'))) {
        throw 'Keep this installer in the configured ERP folder, beside its .env file.'
    }
    $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    Write-Host "Backup folder: $backupDirectory"
    Write-Host 'Checking the first backup now. Docker and the Dences database must already be running...'
    & $powershell -NoProfile -ExecutionPolicy Bypass -File $backupScript -BackupDirectory $backupDirectory
    if ($LASTEXITCODE -ne 0) {
        throw 'The first backup failed. Start Dences, check OneDrive, and try again. The backup schedule was not changed.'
    }

    $arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -BackupDirectory "{1}"' -f $backupScript, $backupDirectory
    $action = New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory $projectDirectory
    # Omitting RepetitionDuration leaves this two-hour repetition indefinite.
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddHours(2) -RepetitionInterval (New-TimeSpan -Hours 2)
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 10) -ExecutionTimeLimit (New-TimeSpan -Hours 1)
    $task = New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Back up the Dences PostgreSQL database to OneDrive every two hours while this user is signed in. Docker must be running.'
    Register-ScheduledTask -TaskName $taskName -InputObject $task -Force | Out-Null
    $installed = Get-ScheduledTask -TaskName $taskName
    if ([System.Xml.XmlConvert]::ToTimeSpan($installed.Triggers[0].Repetition.Interval).TotalHours -ne 2) {
        throw 'The registered backup interval could not be verified. Check Dences database backup in Task Scheduler.'
    }
    $info = Get-ScheduledTaskInfo -TaskName $taskName
    Write-Host "Installed: $taskName" -ForegroundColor Green
    Write-Host 'A backup was saved now. Future backups run every two hours.'
    Write-Host "Next scheduled backup: $($info.NextRunTime)"
    Write-Host 'Keep Windows signed in, Docker running, and OneDrive syncing. Missed backups run when available.'
    Write-Host 'Check the first file on the OneDrive website; saving locally does not confirm upload.'
    Write-Host 'To disable: open Task Scheduler, select Dences database backup, and choose Disable.'
}
catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
