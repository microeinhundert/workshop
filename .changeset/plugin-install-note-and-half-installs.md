---
'@microeinhundert/harness-kit': patch
---

A plugin's hook that blocks a tool call because the kit is not built now tells the agent to install in the plugin's folder (`${CLAUDE_PLUGIN_ROOT}`), not the project root; run `settings sync --plugin` again to rewrite its `hooks/hooks.json`. The `worktree-health` Policy also warns at a session start when a checkout's `node_modules` is half installed, a package of `package-lock.json` without its `package.json`, as a killed install leaves it, and says to run the install again.
