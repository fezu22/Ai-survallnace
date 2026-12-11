$pip = ".\.venv\Scripts\pip.exe"
& $pip install --upgrade pip
& $pip install `
  "Django==5.2.3" `
  "django-mongodb-backend==5.2.1" `
  "djangorestframework==3.15.2" `
  "djangorestframework-simplejwt==5.3.1" `
  "django-environ==0.11.2" `
  "celery==5.4.0" `
  "redis==5.0.8" `
  "boto3==1.35.0" `
  "pytest==8.3.0" `
  "pytest-django==4.9.0" `
  "pymongo==4.9.2"
Write-Host "All packages installed."
