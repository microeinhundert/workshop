---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` no longer runs a linter again that passed in the same session, until its command or a changed file it takes is different. A slow linter costs its time once and not at every end of a turn. A linter names other files that change its result, such as headers and its configuration, in the new option `rerunOn`; every preset names its own. A file that git ignores, such as `build/compile_commands.json`, counts when `rerunOn` names it without a wildcard; ignored folders are never searched.
