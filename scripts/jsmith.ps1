$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3 -m agent @args
  } elseif (Get-Command python -ErrorAction SilentlyContinue) {
    & python -m agent @args
  } else {
    throw "Python not found. Install Python 3.10+ or run: python -m agent ..."
  }
} finally {
  Pop-Location
}
