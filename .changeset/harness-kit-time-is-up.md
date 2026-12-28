---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` answers when its time is up: the agent reads what the finished linters found, and which linter did not finish and how long it had, instead of only that the Policy did not decide. The linter that ran out of time runs after the others at the next stop, so it no longer keeps them from running. `stop-command` names its command and how long that had.
