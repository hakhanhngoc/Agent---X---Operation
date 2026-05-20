# Agent-X — Backup Postgres (PowerShell version cho dev Windows / portable Postgres).
# Usage:
#   ./pg-backup.ps1
#   $env:DB_NAME = "agentx"; $env:PGPASSWORD = "postgres_dev_pwd"; ./pg-backup.ps1

$ErrorActionPreference = "Stop"

$PgHost = $env:PGHOST; if (-not $PgHost) { $PgHost = "localhost" }
$PgPort = $env:PGPORT; if (-not $PgPort) { $PgPort = "5432" }
$PgUser = $env:PGUSER; if (-not $PgUser) { $PgUser = "postgres" }
$DbName = $env:DB_NAME; if (-not $DbName) { $DbName = "agentx" }
$BackupDir = $env:BACKUP_DIR; if (-not $BackupDir) { $BackupDir = "./backups" }
$RetentionDays = if ($env:RETENTION_DAYS) { [int]$env:RETENTION_DAYS } else { 14 }

# Portable pg_dump
$PgDump = if ($env:PG_DUMP) { $env:PG_DUMP } else { Join-Path $env:USERPROFILE "dev-tools\pg\bin\pg_dump.exe" }
if (-not (Test-Path $PgDump)) {
    $PgDump = "pg_dump"  # fallback to PATH
}

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$Ts = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$Out = Join-Path $BackupDir "${DbName}_${Ts}.dump"
$Log = Join-Path $BackupDir "${DbName}_${Ts}.log"

Write-Host "[$(Get-Date -Format o)] Starting pg_dump db=$DbName -> $Out"
"[$(Get-Date -Format o)] Starting pg_dump db=$DbName -> $Out" | Out-File -FilePath $Log -Encoding utf8

& $PgDump --host=$PgHost --port=$PgPort --username=$PgUser `
    --format=custom --compress=6 --no-owner --no-privileges `
    --file=$Out $DbName 2>> $Log

if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed (exit $LASTEXITCODE) — xem $Log"
}

# SHA256 checksum
$Hash = (Get-FileHash -Algorithm SHA256 $Out).Hash.ToLower()
"$Hash  $(Split-Path $Out -Leaf)" | Out-File -FilePath "$Out.sha256" -Encoding ascii

# Rotate
Get-ChildItem $BackupDir -Filter "${DbName}_*.dump*" | Where-Object {
    $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays)
} | Remove-Item -Force
Get-ChildItem $BackupDir -Filter "${DbName}_*.log" | Where-Object {
    $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays)
} | Remove-Item -Force

$Size = "{0:N2} MB" -f ((Get-Item $Out).Length / 1MB)
Write-Host "[$(Get-Date -Format o)] Backup OK size=$Size retention=${RetentionDays}d"
