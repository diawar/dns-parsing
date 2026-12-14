$ErrorActionPreference = 'Stop'
$name = 'DNS-Almaty-Prices'
$exe = (Resolve-Path "$PSScriptRoot\node_modules\electron\dist\electron.exe").Path
$script = (Resolve-Path "$PSScriptRoot\main.cjs").Path
$existing = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if ($existing -and ($existing.Actions.Execute -ne $exe -or $existing.Actions.Arguments -ne ('"' + $script + '"'))) {
    throw "A different task already uses $name"
}
$action = New-ScheduledTaskAction -Execute $exe -Argument ('"' + $script + '"') -WorkingDirectory $PSScriptRoot
$triggers = @((New-ScheduledTaskTrigger -Daily -At '06:00'),(New-ScheduledTaskTrigger -Daily -At '18:00'))
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 15) -ExecutionTimeLimit (New-TimeSpan -Hours 6)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Force | Select-Object TaskName,State
(Get-ScheduledTask -TaskName $name).Triggers | Select-Object StartBoundary,DaysInterval,Enabled
Get-ScheduledTaskInfo -TaskName $name | Select-Object NextRunTime
