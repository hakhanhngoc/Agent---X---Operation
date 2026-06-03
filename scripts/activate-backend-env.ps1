# Kích hoạt Java 21 + Maven cho shell hiện tại (KHÔNG thay đổi env hệ thống).
# Dùng: . .\scripts\activate-backend-env.ps1
#   (chú ý dấu chấm + space để dot-source vào shell hiện tại)

$ErrorActionPreference = 'Stop'

$javaHome = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot'
$mvnHome  = 'C:\ProgramData\chocolatey\lib\maven\apache-maven-3.9.16'

if (-not (Test-Path "$javaHome\bin\java.exe")) {
  Write-Error "JAVA_HOME khong ton tai: $javaHome"
  return
}
if (-not (Test-Path "$mvnHome\bin\mvn.cmd")) {
  Write-Error "Maven khong ton tai: $mvnHome"
  return
}

$env:JAVA_HOME = $javaHome
$env:Path = "$javaHome\bin;$mvnHome\bin;" + $env:Path

Write-Host "OK - Java 21 + Maven da kich hoat cho shell nay." -ForegroundColor Green
& "$javaHome\bin\java.exe" -version
& "$mvnHome\bin\mvn.cmd" -version | Select-Object -First 2
