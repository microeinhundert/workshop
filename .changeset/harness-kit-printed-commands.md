---
'@microeinhundert/harness-kit': patch
---

A command the kit prints for the agent to run holds a branch, a remote, a plugin or a path as one word of the shell. Git accepts a branch named `feature/$(…)`, and the `git push` of `work-saved` and `pull-request` printed it as it is, so an agent that ran the line ran what the name holds, which another person may have chosen. Such a name is in single quotes now, a branch that starts with `-` or `+` is pushed as `refs/heads/<branch>`, and a `createHint` is not filled with a name that holds shell syntax. Ordinary names print as before.
