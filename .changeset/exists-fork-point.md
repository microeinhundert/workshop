---
'@microeinhundert/harness-kit': patch
---

The `pull-request` Policy's `exists` check no longer asks for a pull request for a branch whose only commits were inherited from a parent branch that was rebased, amended or moved on: it uses `git merge-base --fork-point` where the reflog has the parent's old tip, and falls back to the commits beyond the bases and dependency branches where it has none (a fresh clone, a CI checkout).
