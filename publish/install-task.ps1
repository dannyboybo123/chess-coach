# Creates the Windows task "Chess builder": daily 23:00, runs on battery, ends itself by 00:10.
# StartBoundary is written without a zone offset so the time stays 23:00 across daylight-saving changes.
$script = Join-Path $PSScriptRoot 'run-nightly.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At '23:00'
$trigger.StartBoundary = (Get-Date '23:00').ToString('yyyy-MM-ddTHH:mm:ss')
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 70) -StartWhenAvailable:$false
Register-ScheduledTask -TaskName 'Chess builder' -Action $action -Trigger $trigger -Settings $settings -Description 'Chess coach: puzzles from new games, push site (Projects\chess-coach)' -Force | Out-Null
(Get-ScheduledTask -TaskName 'Chess builder').Triggers | Select-Object StartBoundary
