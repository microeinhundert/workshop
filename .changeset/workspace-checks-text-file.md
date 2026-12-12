---
'@microeinhundert/workspace-checks': patch
---

The type of the files a Check receives is now `TextFile`, since it holds the new files git does not ignore as well as the files it tracks. `TrackedFile` remains as a deprecated alias of it, so no existing import breaks.
