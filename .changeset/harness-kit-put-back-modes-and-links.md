---
'@microeinhundert/harness-kit': patch
---

The session-state sweep makes the folders it puts back owner-only (mode 700) like every state folder, and puts files back by renaming them, without replacing an entry the session made, where the file system refuses hard links.
