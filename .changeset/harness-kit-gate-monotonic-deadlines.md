---
'@microeinhundert/harness-kit': patch
---

`gate` and `gate await` keep to their time limits when the machine's clock is set while they wait. The limit was a time of day, so a clock set forward ended a run, its wait for the lock or an await early, and one set back prolonged it.
