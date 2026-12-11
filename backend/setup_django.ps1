#!/usr/bin/env pwsh
# Full Phase 1 setup for the Django backend.
# Run from: D:\work\Apps\Ai Survillance\Antigravity Starter\backend\
# Usage: .\setup_django.ps1

$ErrorActionPreference = "Stop"
$python = ".\.venv\Scripts\python.exe"
$pip    = ".\.venv\Scripts\pip.exe"

Write-Host "=== Step 1: install / upgrade packages ===" -ForegroundColor Cyan
& $pip install -r requirements.txt --quiet

Write-Host "`n=== Step 2: create Django project from MongoDB template ===" -ForegroundColor Cyan
if (Test-Path "manage.py") {
    Write-Host "  manage.py already exists; skipping startproject." -ForegroundColor Yellow
} else {
    & $python -m django startproject config . `
        --template "https://github.com/mongodb-labs/django-mongodb-project/archive/refs/heads/5.2.x.zip"
}

Write-Host "`n=== Step 3: patch config/ with our settings ===" -ForegroundColor Cyan
Copy-Item "_config_patch\settings.py" "config\settings.py" -Force
Copy-Item "_config_patch\urls.py"     "config\urls.py"     -Force
Copy-Item "_config_patch\apps.py"     "config\apps.py"     -Force
Write-Host "  config/ patched."

Write-Host "`n=== Step 4: create core app (if needed) ===" -ForegroundColor Cyan
if (-not (Test-Path "core\apps.py")) {
    & $python manage.py startapp core
    Write-Host "  core app created."
} else {
    Write-Host "  core/ already exists, skipping."
}
# Ensure our models.py stays (startapp creates a blank one — do NOT overwrite)
Write-Host "  Keeping existing core/models.py."

Write-Host "`n=== Step 5: check ===" -ForegroundColor Cyan
& $python manage.py check

Write-Host "`n=== Step 6: makemigrations ===" -ForegroundColor Cyan
& $python manage.py makemigrations core

Write-Host "`n=== Step 7: migrate ===" -ForegroundColor Cyan
& $python manage.py migrate

Write-Host "`n=== Step 8: verify collections ===" -ForegroundColor Cyan
& $python verify_collections.py

Write-Host "`nPhase 1 complete. Run: .\.venv\Scripts\python.exe manage.py createsuperuser" -ForegroundColor Green
