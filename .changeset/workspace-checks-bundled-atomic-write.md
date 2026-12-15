---
'@microeinhundert/workspace-checks': patch
---

The atomic write the bin uses no longer leaves its temporary file behind when the write fails after the file was created, and the source hashes of a build leave out symbolic links below a source.
