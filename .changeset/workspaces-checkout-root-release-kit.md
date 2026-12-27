---
'@microeinhundert/release-kit': patch
---

In a git worktree or a submodule that lies inside another repository, `release-kit` never takes the repository around it for its own, also where the worktree's root `package.json` is no valid JSON.
