import os
from pathlib import Path

import django
import environ
import pytest
from pymongo import MongoClient

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
# Force-override so tests never touch the production 'surveillance' database.
os.environ["MONGODB_DB"] = "surveillance_test"


@pytest.fixture(scope="session", autouse=True)
def drop_test_database():
    if not os.environ.get("MONGODB_URI"):
        environ.Env.read_env(Path(__file__).resolve().parent / ".env")

    with MongoClient(os.environ["MONGODB_URI"]) as client:
        db = client["surveillance_test"]
        names = db.list_collection_names()
        for name in names:
            db.drop_collection(name)


def pytest_configure(config):
    django.setup()
