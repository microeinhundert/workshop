---
'@microeinhundert/harness-kit': patch
---

On a Node.js that is too old for it, `harness-kit` now says how to get the right one, after which version it needs and which it found: quit the app that ran it and open it again, or start the app or the command from a shell with a newer Node.js. A session start shows this in its notice. The `harness-kit` command says it too where its build is missing, instead of ending with a stack trace or naming a build that would not help.
