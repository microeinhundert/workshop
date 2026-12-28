---
'@microeinhundert/harness-kit': minor
---

A new built-in Policy, `lint-on-stop`, runs your project's linters when the agent ends its turn and keeps the turn going while one of them fails. List the linters under `linters` as you list formatters for `format-on-edit`: each has a `glob` and a `run`, whose argument `{files}` stands for the changed files the linter takes. Every linter that takes a changed file runs, and the agent reads all their findings at once. A linter whose program is missing holds the turn with its install hint.

A changed file whose name holds `$$`, `$&`, a space at its start or a character git prints in quotes, such as `ü`, now reaches a formatter and counts for a `stop-command` under its own name.
