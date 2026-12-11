---
'@microeinhundert/harness-kit': patch
---

A checkout whose kit is not built, or whose configuration does not load, can be repaired from any folder: the hook lets through the install that names the project root (`npm ci --prefix <root>`, pnpm's `--dir`, bun's `--cwd`) from anywhere and the bare install only from the root, since npm runs a bare `npm ci` in a workspace folder for that workspace alone and removes the kit, which locked the session out. Every message names that install. A session start of an npm project now compares `node_modules/.package-lock.json` with `package-lock.json` before the kit runs and, when they differ, names the stale install and the same repair instead of failing later with `Cannot find package`. Run `harness-kit settings sync` to write the new hook entries.
