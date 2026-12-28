---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` holds the turn when clang-tidy skips the changed sources because its compile database is empty. clang-tidy passes then, so the turn used to end with nothing checked. The agent reads which sources were skipped and that `compile_commands.json` has to be written again. A linter you write out does the same with `findings: 'clang-tidy'`.
