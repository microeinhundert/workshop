---
'@microeinhundert/workspace-checks': patch
---

On a Node.js that is too old for it, `workspace-checks` now says how to get the right one, after which version it needs and which it found: quit the app that ran it and open it again, or start the app or the command from a shell with a newer Node.js. It says so too where its build is missing, instead of ending with a stack trace or naming a build that would not help.
