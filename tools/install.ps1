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
  $exe = Join-Path $to 'urcade.exe'
  if (Get-Process urcade -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) {
    throw 'Urcade is running. Close its window, then try again.'
  }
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
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    $before = "$to-before-$([guid]::NewGuid())"
    if (Test-Path $to) { Move-Item $to $before }
    try { Move-Item (Join-Path $new 'urcade') $to } catch {
      # Whatever went wrong, the version from before comes back.
      Remove-Item -Recurse -Force $to -ErrorAction SilentlyContinue
      if (Test-Path $before) { Move-Item $before $to }
      throw
    }
    # A virus scanner can hold on to a file for a moment. Then it goes with the next update.
    Get-ChildItem (Split-Path $to) -Filter 'Urcade-before-*' | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  } finally {
    Remove-Item -Recurse -Force $new -ErrorAction SilentlyContinue
  }

  # Windows' usual way, WScript.Shell, fails when the user's name has letters from another alphabet.
  $menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  try {
    [IO.File]::WriteAllBytes((Join-Path $menu 'Urcade.lnk'), @())
    $link = (New-Object -ComObject Shell.Application).NameSpace($menu).ParseName('Urcade.lnk').GetLink
    $link.Path = $exe
    $link.Save()
    Write-Host 'Installed. Next time, you find Urcade in the Start menu.'
  } catch {
    Remove-Item (Join-Path $menu 'Urcade.lnk') -ErrorAction SilentlyContinue
    Write-Host "Installed. Next time, start it here: $exe"
  }
  if (-not $env:URCADE_NO_START) { Start-Process $exe }
}
