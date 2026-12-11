# @microeinhundert/architecture-lint: agent instructions

Adds to the root `AGENTS.md`. The plugin is assembled with `rulePlugin` of `@microeinhundert/oxlint-config` (`src/app/plugin.ts`), which guards the rule against a crash; the rule-writing traps are in [`../oxlint-config/AGENTS.md`](../oxlint-config/AGENTS.md).

Oxlint loads the rule's modules before any subpath import resolves, so `src/` imports its neighbours relatively. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
