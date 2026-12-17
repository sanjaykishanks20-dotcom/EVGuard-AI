$root = $PSScriptRoot
$python = "$root\.venv\Scripts\python.exe"

if (!(Test-Path $python)) {
    throw "Run team_setup_windows.ps1 first."
}

Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; & '$python' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; & '$python' -m uvicorn app.research_main:app --host 127.0.0.1 --port 8001"

Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm.cmd run start"

Write-Host "Open http://localhost:3000 after services are ready."
