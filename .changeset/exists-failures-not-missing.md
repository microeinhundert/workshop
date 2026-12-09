---
'@microeinhundert/harness-kit': patch
---

A check whether a file exists (the configuration, a lockfile, a stack marker, a stop command's file, a git operation's marker, the folder a git lookup starts from) no longer reads every failure as a missing file: a path the kit may not look at still counts as missing, as `test -e` reads it, while any other failure (an I/O error) ends the run with its reason instead of passing for "not there". The configuration's own lookup reads them the same way: a `--config` path or a configuration file the kit may not look at is a missing configuration, and one whose existence an I/O error hides is reported as a configuration that cannot be loaded, naming the file and the error.
