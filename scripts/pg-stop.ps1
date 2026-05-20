# Stop the portable Postgres instance.

$pgBin = "C:\Users\HaNN54\dev-tools\pg\bin"
$pgData = "C:\Users\HaNN54\dev-tools\pgdata"

if (-not (Test-Path "$pgData\PG_VERSION")) {
    Write-Output "Postgres data dir not found, nothing to stop."
    exit 0
}

$status = & "$pgBin\pg_ctl.exe" -D $pgData status 2>&1
if ($status -notmatch "server is running") {
    Write-Output "Postgres is not running."
    exit 0
}

Write-Output "Stopping Postgres..."
& "$pgBin\pg_ctl.exe" -D $pgData -m fast stop
