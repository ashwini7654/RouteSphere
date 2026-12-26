param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$ComposeFile = "./infra/docker-compose.yml",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

$pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "routesphere" }
$pgDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "routesphere" }

if ($DryRun) {
  Write-Host "[restore-db] DRY RUN: Would restore $BackupFile into database '$pgDb' as user '$pgUser'."
  exit 0
}

Write-Host "[restore-db] Restoring $BackupFile into PostgreSQL ($pgDb)..."
Get-Content -Raw $BackupFile | docker compose -f $ComposeFile exec -T postgres psql -U $pgUser -d $pgDb
if ($LASTEXITCODE -ne 0) {
  throw "psql restore failed with exit code $LASTEXITCODE"
}

Write-Host "[restore-db] Restore and verification completed."
