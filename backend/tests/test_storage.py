from app.core.storage import JsonStore


def test_json_store_returns_empty_for_corrupt_file(tmp_path) -> None:
    store_path = tmp_path / "providers.json"
    store_path.write_text("{not valid json", encoding="utf-8")

    assert JsonStore(store_path).read() == []


def test_json_store_writes_records_atomically(tmp_path) -> None:
    store_path = tmp_path / "providers.json"
    store = JsonStore(store_path)

    store.write([{"id": "provider-1", "label": "本地模型"}])

    assert store_path.read_text(encoding="utf-8").endswith("\n")
    assert store.read() == [{"id": "provider-1", "label": "本地模型"}]
