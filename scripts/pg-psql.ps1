# Open a psql shell against the local agentx database.
# Usage: .\scripts\pg-psql.ps1 [extra psql args]

$pgBin = "C:\Users\HaNN54\dev-tools\pg\bin"
$env:PGPASSWORD = "agentx_dev_pwd"
& "$pgBin\psql.exe" -h localhost -U agentx -d agentx @args
$env:PGPASSWORD = $null
