# Put an Admit One icon on the desktop: .\scripts\create-shortcut.ps1
param([string]$Folder = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot
$python = Join-Path $root 'backend\.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { throw "Run 'uv sync' in the backend folder first." }
if (-not (Test-Path (Join-Path $root 'frontend\dist\index.html'))) {
    throw "Run 'npm run build' in the frontend folder first."
}

$file = Join-Path $Folder 'Admit One.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
$link.TargetPath = $python
$link.Arguments = '-m app.launch'
$link.WorkingDirectory = Join-Path $root 'backend'
$link.IconLocation = Join-Path $root 'scripts\movie-money.ico'
$link.WindowStyle = 7  # minimized
$link.Description = 'Open Admit One'
$link.Save()

# The app used to be called Movie Money. Replace its icon, if it's ours.
$old = Join-Path $Folder 'Movie Money.lnk'
if ((Test-Path $old) -and (New-Object -ComObject WScript.Shell).CreateShortcut($old).TargetPath -eq $python) {
    Remove-Item $old
}
"Created $file"
