# @microeinhundert/architecture-lint: agent instructions

Adds to the root `AGENTS.md`. The plugin is assembled with `rulePlugin` of `@microeinhundert/oxlint-config` (`src/app/plugin.ts`), which guards the rule against a crash; the traps of writing a rule, which hold here too (relative imports in `src/`, Vitest's globals), are in [`../oxlint-config/AGENTS.md`](../oxlint-config/AGENTS.md#development).
