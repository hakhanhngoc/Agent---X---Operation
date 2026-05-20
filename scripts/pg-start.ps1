# Start the portable Postgres instance used for local dev.
# Data dir + log are kept in C:\Users\HaNN54\dev-tools to stay out of the project tree.

$pgBin = "C:\Users\HaNN54\dev-tools\pg\bin"
$pgData = "C:\Users\HaNN54\dev-tools\pgdata"
$logFile = "C:\Users\HaNN54\dev-tools\pgdata.log"

if (-not (Test-Path $pgBin)) {
    Write-Error "Postgres binaries not found at $pgBin. Run setup again."
    exit 1
}
if (-not (Test-Path "$pgData\PG_VERSION")) {
    Write-Error "Postgres data dir at $pgData is not initialised. Run initdb first."
    exit 1
}

$status = & "$pgBin\pg_ctl.exe" -D $pgData status 2>&1
if ($status -match "server is running") {
    Write-Output "Postgres already running."
    Write-Output $status
    exit 0
}

Write-Output "Starting Postgres (log -> $logFile)..."
& "$pgBin\pg_ctl.exe" -D $pgData -l $logFile -w start
& "$pgBin\pg_ctl.exe" -D $pgData status
