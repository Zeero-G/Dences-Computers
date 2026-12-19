param(
    [Parameter(Mandatory = $true)]
    [string]$BackupDirectory
)

$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$backupId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N')
$containerFile = "/tmp/dences-$backupId.dump"
$stagingDirectory = Join-Path ([System.IO.Path]::GetTempPath()) "dences-$backupId"
$stagingFile = Join-Path $stagingDirectory 'database.dump'

function Invoke-Docker {
    param([string[]]$DockerArguments)
    & docker @DockerArguments
    if ($LASTEXITCODE -ne 0) {
        throw "Docker command failed (exit $LASTEXITCODE). Backup was not completed."
    }
}

Push-Location $projectDirectory
try {
    if (-not (Test-Path (Join-Path $projectDirectory '.env'))) {
        throw 'Configure the project .env file before running the backup.'
    }
    New-Item -ItemType Directory -Path $stagingDirectory | Out-Null
    # Write binary data inside the container, avoiding PowerShell text redirection.
    Invoke-Docker -DockerArguments @('compose', 'exec', '-T', 'database', 'pg_dump', '-U', 'dences', '-d', 'dences', '--format=custom', "--file=$containerFile")
    Invoke-Docker -DockerArguments @('compose', 'exec', '-T', 'database', 'pg_restore', '--list', $containerFile)
    Invoke-Docker -DockerArguments @('compose', 'cp', "database:$containerFile", $stagingFile)
    if ((Get-Item $stagingFile).Length -eq 0) {
        throw 'Backup file is empty.'
    }
    New-Item -ItemType Directory -Force -Path $BackupDirectory | Out-Null
    $destination = Join-Path $BackupDirectory "dences-$backupId.dump"
    $partialDestination = "$destination.partial"
    Copy-Item -LiteralPath $stagingFile -Destination $partialDestination
    Move-Item -LiteralPath $partialDestination -Destination $destination
    Write-Output "Backup saved: $destination"
    Write-Output 'Check OneDrive sync status. A saved local file is not confirmation of cloud upload.'
}
finally {
    # Remove only this run's temporary files. Retained backups are never pruned.
    & docker compose exec -T database rm -f $containerFile
    if ($LASTEXITCODE -ne 0) {
        Write-Warning 'Could not remove the temporary dump inside the database container.'
    }
    if (Test-Path $stagingDirectory) {
        Remove-Item -LiteralPath $stagingDirectory -Recurse -Force
    }
    Pop-Location
}
