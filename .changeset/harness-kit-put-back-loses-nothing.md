---
'@microeinhundert/harness-kit': patch
---

A session that writes its state again just as another session's start sweeps it no longer loses that state where a second sweep runs at the same time or the first one is stopped: what is not yet back in the session's folder is kept, and a later session start puts it back.
