---
'@microeinhundert/workspace-checks': patch
---

The `unused-exports` Check now reads a regex literal as opaque, so a regex that holds a backtick or `/*` no longer hides the exports after it from the Check. It also reads `export type * from`, `export *` through any depth of modules, `import()` of a template literal, string-named members and destructured exports.
