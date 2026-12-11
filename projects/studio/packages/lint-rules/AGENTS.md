# studio-lint-rules: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

- A rule is one file in `src/app/lint/`, registered with its level in the one table of `src/app/studio-plugin.ts` (`rulePlugin`), from which `plugin.ts` and `STUDIO_RULES` (`rules.ts`) follow. A rule that only some packages can use is `off` in the table, with a `note` saying which package enables it.
- Build a rule from the AST helpers of the house rules, `@microeinhundert/oxlint-config/rule-kit/<module>.ts`, and test it with `ruleTester` of `@microeinhundert/oxlint-config/rule-tester`.
- `src/` imports its neighbours relatively, never through the package's own subpaths: Oxlint loads the plugin's modules before any subpath import resolves.
- Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
