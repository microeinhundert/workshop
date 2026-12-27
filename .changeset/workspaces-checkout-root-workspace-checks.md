---
'@microeinhundert/workspace-checks': patch
---

In a git worktree or a submodule that lies inside another repository, `workspace-checks` never takes the repository around it for its own: where the root `package.json` is no valid JSON, it fails, and no longer checks the files of the other checkout.
