---
'@microeinhundert/workspace-checks': patch
---

The failure of the file listing is now `TextFilesUnlisted` (it was `TrackedFilesUnlisted`), named like the text files it lists, which include the untracked files git does not ignore. Code that matches the tag or imports the class takes the new name.
