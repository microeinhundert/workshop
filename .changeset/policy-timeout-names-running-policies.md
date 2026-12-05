---
'@microeinhundert/harness-kit': patch
---

A Policy timeout names every Policy that was running when it fired. A Policy that holds the event loop makes the timers of the others fire late, so the refusal used to name whichever Policy's timer fired first, which could be a fast one; it now adds the Policies still running, one of which is the slow one.
