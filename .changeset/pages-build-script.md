---
'@microeinhundert/release-kit': minor
---

A Pages target's site is built by a script of its `package.json`, run with `npm run` in the workspace's folder, so any repository can release one: `buildScript` names it, and `build` is the default. `buildTask` is gone, and a configuration that still names it is refused. If your site's build needs other workspaces built first, name a script in `buildScript` that builds them too.
