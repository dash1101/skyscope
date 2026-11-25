# SkyScope one-line installer for Windows (per-user, no admin).
#   irm https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.ps1 | iex
$ErrorActionPreference = "Stop"
$Repo = "dash1101/skyscope"
$Dest = Join-Path $env:LOCALAPPDATA "skyscope"

function Say($m) { Write-Host "▓▒░ $m" -ForegroundColor Cyan }

$py = $null
foreach ($c in @("py", "python", "python3")) {
  $cmd = Get-Command $c -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source -notlike "*WindowsApps*") { $py = $cmd.Source; break }
}
if (-not $py) {
  Write-Host "SkyScope needs Python 3.8 or newer: https://www.python.org/downloads/ (tick 'Add python.exe to PATH'), then run this again." -ForegroundColor Red
  return
}

Say "Fetching SkyScope…"
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("skyscope-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null
$zip = Join-Path $tmp "skyscope.zip"
Invoke-WebRequest "https://github.com/$Repo/archive/refs/heads/main.zip" -OutFile $zip -UseBasicParsing
Expand-Archive $zip -DestinationPath $tmp
if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
Move-Item (Join-Path $tmp "skyscope-main") $Dest
Remove-Item $tmp -Recurse -Force

# A launcher command and a Start menu shortcut
$cmdFile = Join-Path $Dest "skyscope.cmd"
Set-Content $cmdFile "@echo off`r`n`"$py`" `"$Dest\skyscope.py`" %*" -Encoding ASCII
$lnk = Join-Path ([Environment]::GetFolderPath("Programs")) "SkyScope.lnk"
$sh = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$sh.TargetPath = $py
$sh.Arguments = "`"$Dest\skyscope.py`""
$sh.WorkingDirectory = $Dest
$sh.Save()

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (($userPath -split ";") -notcontains $Dest) {
  [Environment]::SetEnvironmentVariable("Path", "$userPath;$Dest", "User")
}

Say "Installed to $Dest. Open SkyScope from the Start menu, or type 'skyscope' in a new terminal."
Start-Process $py -ArgumentList "`"$Dest\skyscope.py`"" -WorkingDirectory $Dest
