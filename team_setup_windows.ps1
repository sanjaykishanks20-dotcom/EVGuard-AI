$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

py -3.11 -m venv .venv
if ($LASTEXITCODE -ne 0) { throw "Venv creation failed" }

$python = "$PSScriptRoot\.venv\Scripts\python.exe"

& $python -m pip install --upgrade pip

if (Test-Path "backend\requirements.txt") {
    & $python -m pip install -r backend\requirements.txt
}
elseif (Test-Path "requirements.txt") {
    & $python -m pip install -r requirements.txt
}
else {
    throw "Requirements file not found. Consult README."
}

if ($LASTEXITCODE -ne 0) {
    throw "Dependency installation failed"
}

& $python -m pip install ipykernel notebook

& $python -m ipykernel install --user --name evguard-team --display-name "EVGuard Team Python 3.11"

Set-Location "$PSScriptRoot\frontend"

if (Test-Path "package-lock.json") {
    npm.cmd ci
}
else {
    npm.cmd install
}

if ($LASTEXITCODE -ne 0) {
    throw "Frontend installation failed"
}

$env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:8001"

npm.cmd run build

if ($LASTEXITCODE -ne 0) {
    throw "Frontend build failed"
}

Write-Host "EVGuard setup completed."
