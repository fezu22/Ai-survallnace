"""
Phase 1 verification: check that all 13 collections and key indexes exist.
Run from backend/ with the venv active. Never prints the connection string.
"""
import os, sys
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

import environ
from pathlib import Path
env = environ.Env()
environ.Env.read_env(Path(__file__).parent / ".env")

import pymongo

uri = env("MONGODB_URI")
db_name = env("MONGODB_DB", default="surveillance")

client = pymongo.MongoClient(uri, serverSelectionTimeoutMS=10000)
db = client[db_name]

EXPECTED = [
    "clients", "branches", "users", "user_branches",
    "cameras", "zones", "camera_status_history", "device_keys",
    "events", "clips", "feedback", "push_tokens", "audit_log",
]

collections = set(db.list_collection_names())
print(f"\nDatabase: {db_name}")
print(f"Collections found ({len(collections)}):")
ok = True
for name in EXPECTED:
    found = name in collections
    mark = "✓" if found else "✗ MISSING"
    print(f"  {mark}  {name}")
    if not found:
        ok = False

# Check key indexes
print("\nKey indexes:")
for coll_name, index_key, label in [
    ("events",  "event_id",        "unique event_id"),
    ("cameras", ("branch_id", "camera_key"), "unique (branch, camera_key)"),
]:
    indexes = list(db[coll_name].list_indexes())
    if isinstance(index_key, str):
        found = any(index_key in idx["key"] for idx in indexes)
    else:
        found = any(all(k in idx["key"] for k in index_key) for idx in indexes)
    mark = "✓" if found else "✗ NOT FOUND"
    print(f"  {mark}  {coll_name}: {label}")
    if not found:
        ok = False

if ok:
    print("\nAll checks passed.")
else:
    print("\nSome checks FAILED — see above.")
    sys.exit(1)
