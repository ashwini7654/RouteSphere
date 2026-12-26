param(
  [string]$BackupDir = "./infra/backups",
  [int]$RetentionDays = 7,
  [string]$ComposeFile = "./infra/docker-compose.yml"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupFile = Join-Path $BackupDir "routesphere-$timestamp.sql"

Write-Host "[backup-db] Creating PostgreSQL backup at $backupFile..."
$pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "routesphere" }
$pgDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "routesphere" }

docker compose -f $ComposeFile exec -T postgres pg_dump -U $pgUser -d $pgDb > $backupFile
if ($LASTEXITCODE -ne 0) {
  throw "pg_dump failed with exit code $LASTEXITCODE"
}

Write-Host "[backup-db] Pruning backups older than $RetentionDays days..."
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "routesphere-*.sql" |
  Where-Object { $_.LastWriteTime -lt $cutoff } |
  Remove-Item -Force

Write-Host "[backup-db] Completed successfully."
