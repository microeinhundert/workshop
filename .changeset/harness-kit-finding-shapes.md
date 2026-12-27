---
'@microeinhundert/harness-kit': major
---

`stop-command` no longer has the option `output.dedupe`. A configuration that sets it does not load, and `harness-kit config check` names the entry and the section of the migration guide, ["From 2.x to 3.0"](https://microeinhundert.com/harness-kit/docs/operate/migrating#from-2x-to-30). Remove `dedupe: 'none'`. In place of `dedupe: 'tsc'`, run the type check as a linter of `lint-on-stop` with `findings: 'tsc'`, which lists an error that several places have once, as before. `maxLines` and `maxLineChars` stay.

A linter of `lint-on-stop` takes `findings`, which says how it prints, so that the agent reads a problem it repeats once: `'tsc'` for the TypeScript compiler, and `'clang-tidy'`, which lists a problem in a header once, with its notes, when several source files report it. A linter without it has every line shown.
