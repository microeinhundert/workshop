---
'@microeinhundert/harness-kit': patch
---

The refusal a hook gives while the kit's bin is missing now says that a running install or build is the likely cause (an `npm ci` empties `node_modules` for every agent working in the checkout) and that waiting for it to finish and retrying will pass. Run `harness-kit settings sync` to regenerate the hook entries with the new text.
