# PowerShell 7. Run in the repository root. Keep the independent checkout for diagnostics.
param([Parameter(Mandatory)][string]$Destination)

$ErrorActionPreference = 'Stop'
if ($env:DND_PERSONAL_ART) { throw 'Run with the standard assets' }
$repo = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
if ($repo -ne (Get-Location).Path) { throw 'Run in the repository root' }
$dest = [IO.Path]::GetFullPath($Destination, $repo)
if (Test-Path -LiteralPath $dest) { throw "Use a fresh destination: $dest" }
$revision = git rev-parse HEAD
if ($LASTEXITCODE) { throw 'Missing HEAD' }
git clone --quiet --local --no-hardlinks . $dest
if ($LASTEXITCODE) { throw 'Clone failed' }

$proof = Join-Path $repo 'test-results/mobile/art'
New-Item -ItemType Directory -Path $proof -Force | Out-Null
$log = Join-Path $proof 'cold.log'
function Invoke-MobileCheck([string[]]$Command) {
    $program = $Command[0]
    $params = $Command[1..($Command.Count - 1)]
    $title = $Command -join ' '
    "[$(Get-Date -Format o)] $title" | Add-Content -Encoding utf8 -LiteralPath $log
    & $program @params *> ./run.log
    $code = $LASTEXITCODE
    Get-Content -LiteralPath ./run.log -Encoding utf8 |
        Where-Object { $_ -match 'OK|Проверен|совпаден|проверке|записей|precache|added [0-9]|built in|Кэш установки' } |
        Select-Object -Last 16 | Add-Content -Encoding utf8 -LiteralPath $log
    "Exit $code" | Add-Content -Encoding utf8 -LiteralPath $log
    if ($code) {
        Get-Content -LiteralPath ./run.log -Tail 15
        throw "Failed $title"
    }
}

Push-Location -LiteralPath $dest
try {
    if ((git rev-parse HEAD) -ne $revision) { throw 'Wrong revision in clone' }
    if (Test-Path -LiteralPath .bg3-cache) { throw 'Unexpected initial cache' }
    "git clone --local --no-hardlinks · clean, no .bg3-cache" | Set-Content -Encoding utf8 -LiteralPath $log
    $revision | Add-Content -Encoding utf8 -LiteralPath $log
    node --version | Add-Content -Encoding utf8 -LiteralPath $log
    Invoke-MobileCheck @('npm','ci')
    Invoke-MobileCheck @('npm','run','data')
    Invoke-MobileCheck @('node','docs/mobile/verify.mjs','--list')
    Invoke-MobileCheck @('node','docs/mobile/check-app-art.mjs')
    Invoke-MobileCheck @('npm','run','build')
    Invoke-MobileCheck @('node','docs/mobile/check-app-art.mjs','preview')
    Invoke-MobileCheck @('node','tools/mobile/verify-art.mjs')
    Copy-Item -Path test-results/mobile/art/* -Destination $proof -Force
} finally {
    Pop-Location
}
node tools/mobile/art-ledger.mjs
if ($LASTEXITCODE) { throw 'Clean install evidence incomplete' }
