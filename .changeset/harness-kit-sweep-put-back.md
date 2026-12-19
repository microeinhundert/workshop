---
'@microeinhundert/harness-kit': patch
---

The session-state sweep no longer overwrites an entry a session writes while the sweep puts back a folder it set aside: a file is linked into place and a folder made there, so an entry that appeared in the meantime stays as the session wrote it.
