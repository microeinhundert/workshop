---
'@microeinhundert/harness-kit': patch
---

`GIT_SAFETY` now also denies `git stash pop`, which drops the entry it applies and takes the top entry of the one stash every worktree of a repository shares, so an agent's pop can apply and drop another agent's work. `git stash apply <entry>` keeps the entry and stays allowed.
