---
'@microeinhundert/harness-kit': minor
---

Add the option `when: 'touched' | 'changed' | 'always'` to `references` and `stop-command`, so they can run in a session that holds no Touch: `changed` when `git status` shows a changed file (for `stop-command`, one its `whenChanged` covers), `always` at every stop. The default `touched` is the behaviour so far.
