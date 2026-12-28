---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` and `stop-command` judge a command as soon as it exits, on everything it wrote. A command that left a daemon or a background job running held the turn until the check ran out of time, where that program kept the command's output open.
