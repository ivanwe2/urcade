# Installs Urcade @VERSION@ on Windows, for you alone, and starts it:
#   irm https://github.com/ivanwe2/urcade/releases/latest/download/install.ps1 | iex
# It writes to %LOCALAPPDATA%\Programs\Urcade and adds Urcade to the Start menu.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # drawing the bar takes longer than the download
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $version = '@VERSION@'
  $sum = '@windows-x64@'
  $from = if ($env:URCADE_FROM) { $env:URCADE_FROM } else { "https://github.com/ivanwe2/urcade/releases/download/v$version" }
  $to = Join-Path $env:LOCALAPPDATA 'Programs\Urcade'
  $new = Join-Path $env:TEMP "urcade-$([guid]::NewGuid())"
  New-Item -ItemType Directory $new | Out-Null
  try {
    $zip = Join-Path $new 'urcade.zip'
    Write-Host "Downloading Urcade $version, about 100 MB"
    Invoke-WebRequest -UseBasicParsing -Uri "$from/urcade-windows-x64.zip" -OutFile $zip
    if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $sum) {
      throw "The download isn't the file we released, so nothing was installed. Try again, and tell us if it stays that way."
    }
    Expand-Archive $zip $new
    if (Test-Path $to) {
      # Windows doesn't let go of a program that's running.
      try { Rename-Item $to "Urcade-before-$([guid]::NewGuid())" } catch { throw 'Urcade is running. Close its window, then try again.' }
    }
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    Move-Item (Join-Path $new 'urcade') $to
    Get-ChildItem (Split-Path $to) -Filter 'Urcade-before-*' | Remove-Item -Recurse -Force
  } finally {
    Remove-Item -Recurse -Force $new
  }

  $exe = Join-Path $to 'urcade.exe'
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Urcade.lnk'))
  $link.TargetPath = $exe
  $link.Save()
  Write-Host 'Installed. Next time, you find Urcade in the Start menu.'
  if (-not $env:URCADE_NO_START) { Start-Process $exe }
}
