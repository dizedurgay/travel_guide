# Windows: verilen Docker konteyneri çalıştığı sürece bilgisayarın uykuya geçmesini engeller
# (güç ayarlarını değiştirmez; konteyner bitince ya da bu pencere kapanınca istek kalkar).
#   powershell -ExecutionPolicy Bypass -File scripts/keep-awake.ps1 [konteyner-adı]
param([string]$Container = "travel-guide-osm-import")

Add-Type -Namespace TravelGuide -Name Power -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("kernel32.dll")]
public static extern uint SetThreadExecutionState(uint esFlags);
"@
$ES_CONTINUOUS = [uint32]"0x80000000"
$ES_SYSTEM_REQUIRED = [uint32]"0x00000001"

Write-Host "Uyanık tutuluyor: '$Container' çalıştığı sürece bilgisayar uykuya geçmeyecek."
try {
  do {
    [void][TravelGuide.Power]::SetThreadExecutionState($ES_CONTINUOUS -bor $ES_SYSTEM_REQUIRED)
    Start-Sleep -Seconds 60
    $running = docker ps --filter "name=^$Container$" --format "{{.Names}}" 2>$null
  } while ($running)
} finally {
  [void][TravelGuide.Power]::SetThreadExecutionState($ES_CONTINUOUS)
  Write-Host "Konteyner bitti; uyku engeli kaldırıldı."
}
