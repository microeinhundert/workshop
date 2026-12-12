---
'@microeinhundert/harness-kit': patch
---

worktree-health now says a worktree that is behind the main checkout (its HEAD an ancestor of the main HEAD) is behind, apart from one that has diverged, and that the `git merge --ff-only` it names is for a worktree meant to build on the session tip: an agent given an older base on purpose keeps it.
