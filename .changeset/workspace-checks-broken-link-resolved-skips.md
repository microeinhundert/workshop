---
'@microeinhundert/workspace-checks': patch
---

An extending `broken-link` entry can no longer skip a folder the entry it extends does not: the loosening compares the folders the skips resolve to, not their text, so `./x/y` written in another folder is caught. A skip that resolves to the repository root skips the whole repository, and an extended entry whose options do not decode names its own file.
