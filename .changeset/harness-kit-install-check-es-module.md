---
'@microeinhundert/harness-kit': patch
---

The install check a session start runs before the kit is an ES module (`node --input-type=module -e`, `import { readFileSync } from "node:fs"`) instead of CommonJS `require`. Run `npx harness-kit settings sync` after the update to write the new hook entries.
