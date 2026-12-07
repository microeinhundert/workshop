---
'@microeinhundert/harness-kit': patch
---

The `codegraph` Policy clears a stale lock at a session start. A sync turned away with `database is locked by another process` is now looked at: when `.codegraph/codegraph.lock` names a process that is not running (as after a restart of the session's worker process), the Policy runs `codegraph unlock` and syncs again; a lock whose process runs, such as the MCP server's, stays and the context tells the agent to sync by hand, as before.
