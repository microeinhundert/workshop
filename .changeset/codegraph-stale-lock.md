---
'@microeinhundert/harness-kit': patch
---

The `codegraph` Policy clears a stale lock at a session start. A sync turned away with `database is locked by another process` is now looked at: when `.codegraph/codegraph.lock` names a process that is not running (as after a restart of the session's worker process), the Policy runs `codegraph unlock` and syncs again (the lock counts as cleared only when `codegraph unlock` exits with 0). A lock whose process runs, such as the CodeGraph MCP server's, stays, and the context now says that the index is locked by a running process (its PID, most likely the MCP server, which keeps the index current) and that the sync runs again at the next session start, instead of relaying CodeGraph's advice to run `codegraph unlock`, which would break the live lock. An unreadable lock keeps the note that says how to sync by hand.
