import django
import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
# Force-override so tests never touch the production 'surveillance' database.
os.environ["MONGODB_DB"] = "surveillance_test"


def pytest_configure(config):
    django.setup()
