---
'@microeinhundert/workspace-checks': patch
---

The text files a Check reads now include the new files git does not ignore, besides the files it tracks, so a new file that breaks a Check fails before `git add` rather than once it is staged. The configuration files and the baseline are still left out.
