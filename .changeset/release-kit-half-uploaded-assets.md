---
'@microeinhundert/release-kit': patch
---

An upload to a GitHub Release that broke off no longer counts as attached: GitHub may keep the file's name without its bytes, and the next run now deletes that and uploads the file again. The digest GitHub recorded is compared with the file's, and a file that arrived altered is deleted and fails the job. A file is uploaded as a stream, so its size no longer decides the memory the job takes, and an upload fails once no byte moved for a minute, or once GitHub gave no answer five minutes after the last one, where it failed after 30 seconds in all.
