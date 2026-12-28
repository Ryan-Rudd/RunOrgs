# Return a task definition for inspection. Registration is a separate action.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$BundlePath)

$ErrorActionPreference = "Stop"
$node = (Get-Command -Name "node.exe" -CommandType Application | Select-Object -First 1).Source
$bundle = Get-Item -LiteralPath $BundlePath
if ($bundle.PSIsContainer -or $bundle.Name -ne "runorgsd.cjs") {
    throw "Select the compiled runorgsd.cjs bundle."
}
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $owner -LogonType Interactive -RunLevel Limited
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $owner
$action = New-ScheduledTaskAction -Execute $node -Argument ('"{0}"' -f $bundle.FullName) -WorkingDirectory $bundle.DirectoryName
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "RunOrgs execution coordinator"
