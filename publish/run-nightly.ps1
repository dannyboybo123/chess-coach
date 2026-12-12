# Chess builder: nightly run (Windows task, 23:00). Builds puzzles from new games and pushes the site.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$log = Join-Path $root 'data\nightly-console.log'
"=== $(Get-Date -Format s)" | Out-File -FilePath $log -Append -Encoding utf8
& py -X utf8 -m publish.nightly *>> $log
