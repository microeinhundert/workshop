---
'@microeinhundert/workspace-checks': patch
---

A configuration that cannot load because it imports a name its module does not export now says why. If the module is a chunk of a bundle that a build is rewriting, the message says to retry in a moment. If it is a package whose installed build is older than the configuration, the message names the build to run or the update to install.
