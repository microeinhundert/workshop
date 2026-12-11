---
'@microeinhundert/harness-kit': patch
---

`self-protection` no longer refuses an interpreter run whose code names another file that only holds a guarded name in its text: a longer name (`my-harness.config.ts`, `harness.config.ts.bak`, `docs.claude/settings.json`) or a configuration file's name under a folder it does not lie in (`fixtures/harness.config.ts`). A bare name, a path behind `..` or `~` and a name joined to a folder the code builds are still refused, since the kit cannot tell whether the code writes there.
