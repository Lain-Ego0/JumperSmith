$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$port = if ($args.Count -ge 1) { [int]$args[0] } else { 8080 }

$python = $null
foreach ($cmd in @("python", "py")) {
  $found = Get-Command $cmd -ErrorAction SilentlyContinue
  if ($found) { $python = $found.Source; break }
}
if (-not $python) {
  Write-Error "Python not found. Install Python 3 or open webui/index.html directly."
}

Write-Host "JumperSmith WebUI: http://localhost:$port"
& $python (Join-Path $root "scripts\serve.py") $port
