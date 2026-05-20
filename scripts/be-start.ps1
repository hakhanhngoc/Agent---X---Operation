# Start the backend with the dev profile (auto-includes Redis exclusion + admin bootstrap).
# Run from project root: .\scripts\be-start.ps1
# Logs go to backend.log; stops on Ctrl+C.

$ErrorActionPreference = "Stop"
$env:JAVA_HOME = "C:\Users\HaNN54\dev-tools\jdk-21.0.5+11"
$env:Path = "$env:JAVA_HOME\bin;C:\Users\HaNN54\dev-tools\apache-maven-3.9.15\bin;$env:Path"
$env:SPRING_PROFILES_ACTIVE = "dev"

$projRoot = Split-Path $PSScriptRoot -Parent
Set-Location "$projRoot\backend"

Write-Output "Starting backend on http://localhost:8080 (dev profile)..."
Write-Output "Stop with Ctrl+C."
& mvn -pl api spring-boot:run "-Dspring-boot.run.profiles=dev"
