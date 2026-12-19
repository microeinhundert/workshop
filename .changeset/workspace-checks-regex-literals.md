---
'@microeinhundert/workspace-checks': patch
---

The `unused-exports` Check now reads a regex literal as opaque, so a regex that holds a backtick or `/*` no longer hides the exports after it from the Check, and a template literal whose substitution nests a template no longer does either. It also reads `export type * from`, `export *` through any depth of modules (never passing a default export on, as `export *` does not), `import()` of a template literal, string-named members and destructured exports; a destructured export that nests a pattern names no wrong export.
