---
'@microeinhundert/harness-kit': minor
---

A new configuration key, `hookRuntime`, names the Node program every hook entry that `harness-kit settings sync` writes runs (an absolute path or one that starts with a variable such as `$HOME` or `${CLAUDE_PLUGIN_ROOT}`), so a plugin can ship one Node 26 for the kit alone. The entry tests that the runtime exists and refuses the call, naming the runtime and the install command, when it does not.
