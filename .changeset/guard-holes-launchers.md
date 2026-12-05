---
'@microeinhundert/harness-kit': patch
---

The interpreter guard reads package launchers more strictly. Only `uv run --directory` moves the folder its command resolves files from (`--project` does not). When an option the launcher table does not know comes first, every command it may run is read, so `uv run --cache-dir clean.py python3 edit.py` is refused for `edit.py`. A `--directory` whose value the line does not give (`--directory "$D"`) asks.
