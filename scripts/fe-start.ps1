# Start the frontend dev server on http://localhost:5173.
# Run from project root: .\scripts\fe-start.ps1
# Stops on Ctrl+C.

$ErrorActionPreference = "Stop"
$projRoot = Split-Path $PSScriptRoot -Parent
Set-Location "$projRoot\frontend"

Write-Output "Starting Vite dev server on http://localhost:5173..."
Write-Output "Stop with Ctrl+C."
& npm run dev
