---
'@microeinhundert/workspace-checks': patch
---

What a kit says of a failure's cause, in a message or the log, is complete and short:

- **What an error holds in an Effect `Cause`** is named, every defect once and five at most (`cause=TypeError: …`), where the text said only "Constructor adapter can only throw schema issues".
- **A failed validation** says what was expected and where (`cause=Expected number at ["count"]`), in place of nothing or of the whole tree of the Schema.
- **A failure of the file system or a process** is told once, with the system's error (`PlatformError: NotFound: FileSystem.open (/config) (cause=Error: ENOENT: …)`), and no message holds Effect's type markers.
- **A value that is no error** is cut at 300 characters.
