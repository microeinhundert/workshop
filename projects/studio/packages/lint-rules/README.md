# @microeinhundert/studio-lint-rules

The Studio's own lint rules, the `studio` Oxlint plugin (`src/app/plugin.ts`), built with `rulePlugin` from the one table in `src/app/studio-plugin.ts`, which also gives `STUDIO_RULES` the level of each rule. They name the Studio's code, so they live in the Studio and not in the house preset of [`@microeinhundert/oxlint-config`](../../../../packages/oxlint-config/README.md):

- `studio/no-bare-ignore-in-client-module` reports a bare `Effect.ignore` or `Effect.ignoreCause` in a `client/` module of the Site, whose helpers its commands run and `house/no-silent-command-failure` does not follow; `ignoreLogged` and `ignoreCauseLogged` replace it.
- `studio/prefer-studio-select` reports a native `h.select`, which the Studio's select component of its design system replaces.
- `studio/require-settle-call` reports a command of the Site that settles its call with a hand-written `Effect.match` or one of its variants instead of `settleCall` (`src/shared/model/call-failure.ts` of the Site).
- `studio/require-user-scoped-sql` reports a statement of a per-user SQL adapter of the Site that does not name `user_id`; one scoped elsewhere or global carries `studio-allow-unscoped-sql`.

## Adopting it

A Studio package adds `STUDIO_RULES` (`src/app/rules.ts`) to the house preset with `withRulePlugins` of `@microeinhundert/oxlint-config/rule-plugins`, which loads the plugin and enables `studio/prefer-studio-select`:

```ts
const PACKAGE_LINT = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);
```

The Site enables `studio/no-bare-ignore-in-client-module`, `studio/require-settle-call` and `studio/require-user-scoped-sql` itself, since only it has `settleCall` and per-user SQL adapters.

## Development

A rule is built from the AST helpers of the house rules, `@microeinhundert/oxlint-config/rule-kit/<module>.ts`, and tested with `ruleTester` of `@microeinhundert/oxlint-config/rule-tester`. Oxlint loads the plugin's modules before any subpath import resolves, so `src/` imports its neighbours relatively; Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.
