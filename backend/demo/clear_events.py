"""Clear event and clip documents from the surveillance database."""

from pathlib import Path

from pymongo import MongoClient


def main():
    values = {}
    for line in (Path(__file__).resolve().parents[1] / ".env").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        if key.strip() in ("MONGODB_URI", "MONGODB_DB"):
            values[key.strip()] = value.strip().strip('"').strip("'")
    database_name = values.get("MONGODB_DB", "surveillance")
    if database_name != "surveillance":
        raise ValueError("MONGODB_DB must be 'surveillance'.")

    with MongoClient(values["MONGODB_URI"]) as client:
        db = client[database_name]
        for collection in ("events", "clips"):
            result = db[collection].delete_many({})
            print(f"{collection}: {result.deleted_count} documents deleted")

    print("Done. Only events and clips cleared.")


if __name__ == "__main__":
    main()
