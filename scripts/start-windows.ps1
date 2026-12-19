param([switch]$InstallShortcut, [switch]$Rebuild)

$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot

function Test-DockerReady {
    try {
        & docker info --format '{{.OSType}}' 2>$null | Out-Null
        return ($LASTEXITCODE -eq 0)
    }
    catch { return $false }
}

try {
    if ($InstallShortcut) {
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Start Dences.lnk'))
        $shortcut.TargetPath = Join-Path $projectDirectory 'Start Dences.cmd'
        $shortcut.WorkingDirectory = $projectDirectory
        $shortcut.Description = 'Start Docker and open Dences inventory'
        $iconFile = Join-Path $projectDirectory 'Dences.ico'
        if (Test-Path -LiteralPath $iconFile) {
            $shortcut.IconLocation = "$iconFile,0"
        }
        else { $shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,16" }
        $shortcut.Save()
        exit 0
    }

    Push-Location $projectDirectory
    try {
        if (-not (Test-Path -LiteralPath '.env')) {
            throw 'The .env configuration is missing. Complete the initial setup in WINDOWS-BACKUP.md first.'
        }

        if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
            $dockerBin = @(
                (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin'),
                (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin')
            ) | Where-Object { Test-Path (Join-Path $_ 'docker.exe') } | Select-Object -First 1
            if ($dockerBin) {
                $env:PATH = "$dockerBin;$env:PATH"
            }
            else { throw 'Install Docker Desktop with the WSL 2 backend first.' }
        }

        Write-Host 'Starting Dences inventory...'
        if (-not (Test-DockerReady)) {
            $desktopCandidates = @(
                (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'),
                (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe')
            )
            $desktop = $desktopCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
            if (-not $desktop) { throw 'Open Docker Desktop, then double-click Start Dences again.' }
            Start-Process -FilePath $desktop
            Write-Host 'Waiting for Docker Desktop. The first startup can take a few minutes...'
            $deadline = (Get-Date).AddMinutes(4)
            while (-not (Test-DockerReady)) {
                if ((Get-Date) -ge $deadline) {
                    throw 'Docker Desktop is not ready. Open it, complete any WSL/setup prompts, and try again.'
                }
                Start-Sleep -Seconds 3
            }
        }

        $osType = & docker info --format '{{.OSType}}'
        if ($LASTEXITCODE -ne 0 -or "$osType".Trim() -ne 'linux') {
            throw 'Switch Docker Desktop to Linux containers, then try again.'
        }

        # Capture expanded configuration privately: it includes database/auth secrets.
        $compose = @('compose', '--project-directory', $projectDirectory, '--env-file', (Join-Path $projectDirectory '.env'), '-f', (Join-Path $projectDirectory 'compose.yaml'))
        $configText = & docker @compose config --format json
        if ($LASTEXITCODE -ne 0) { throw 'Check that .env contains POSTGRES_PASSWORD, BETTER_AUTH_SECRET and BETTER_AUTH_URL.' }
        $config = ($configText -join "`n") | ConvertFrom-Json
        if (-not $config.services.migrate.environment.DATABASE_URL -or -not $config.services.frontend.environment.DATABASE_URL) {
            throw 'compose.yaml is missing its database settings. Replace it with the compose.yaml supplied in the updated transfer ZIP.'
        }
        $appUri = [Uri]$config.services.frontend.environment.BETTER_AUTH_URL
        if (-not $appUri.IsAbsoluteUri -or $appUri.Scheme -notin @('http', 'https')) {
            throw 'BETTER_AUTH_URL in .env must be a complete http:// or https:// address.'
        }
        $appUrl = $appUri.GetLeftPart([System.UriPartial]::Authority) + '/staff'

        $missingImages = $false
        $databaseImagePresent = $false
        foreach ($service in @('database', 'migrate', 'frontend')) {
            $image = $config.services.$service.image
            try {
                & docker image inspect $image 2>$null | Out-Null
                if ($LASTEXITCODE -ne 0) { $missingImages = $true }
                elseif ($service -eq 'database') { $databaseImagePresent = $true }
            }
            catch { $missingImages = $true }
        }
        if ($Rebuild -and $databaseImagePresent) {
            Write-Host 'Backing up the existing database before updating...'
            & docker @compose up -d --no-build --wait database
            if ($LASTEXITCODE -ne 0) { throw 'Could not start the existing database for a pre-update backup.' }
            & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'backup-windows.ps1') -BackupDirectory (Join-Path $projectDirectory '.local\backups')
            if ($LASTEXITCODE -ne 0) { throw 'Pre-update backup failed. The update was stopped.' }
        }
        if ($missingImages -or $Rebuild) {
            Write-Host 'Preparing application images. First-time setup needs internet and can take several minutes...'
            if ($Rebuild -and -not $missingImages) {
                # This revision updates application files/dependencies only.
                & docker @compose build frontend migrate
            }
            else { & docker @compose build database frontend migrate }
            if ($LASTEXITCODE -ne 0) { throw 'Image build failed. Check the messages above and your internet connection.' }
        }

        Write-Host 'Starting database and application...'
        & docker @compose up -d --no-build --wait --wait-timeout 180 frontend
        if ($LASTEXITCODE -ne 0) {
            throw 'The application did not become ready. Check Docker Desktop for the dences container errors; do not delete its database volume.'
        }
        Write-Host "Dences is ready: $appUrl"
        Start-Process $appUrl
        Write-Host 'The application keeps running after this window closes.'
    }
    finally { Pop-Location }
}
catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
