# @microeinhundert/studio-lint-rules

The Studio's own lint rules, the `studio` Oxlint plugin. They name the Studio's code, so they live in the Studio and not in the house preset of [`@microeinhundert/oxlint-config`](../../../../packages/oxlint-config/README.md). Private: it is not published.

## Usage

A Studio package adds `STUDIO_RULES` (`@microeinhundert/studio-lint-rules/rules`) to the house preset with `withRulePlugins` of `@microeinhundert/oxlint-config/rule-plugins`, which loads the plugin (`@microeinhundert/studio-lint-rules/plugin`) and enables `studio/prefer-studio-select`:

```ts
const PACKAGE_LINT = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);
```

The other rules are off in `STUDIO_RULES`: a package enables each itself, where it has what the rule names.

## Reference

- `studio/prefer-studio-select` reports a native `h.select`, which the Studio's select component of its design system replaces.
- `studio/no-bare-ignore-in-client-module` reports a bare `Effect.ignore` or `Effect.ignoreCause` in a `client/` module, whose helpers commands run and `house/no-silent-command-failure` does not follow; `ignoreLogged` and `ignoreCauseLogged` replace it.
- `studio/no-boolean-literal-in-message` reports a message or event constructor (`…Message.X(…)`, `…Event.X(…)`, `…Events.X(…)`) called with an object that holds a boolean literal, such as `ChangedBusy({ isBusy: true })`: a flag with two literal values is two messages, `StartedRun` and `EndedRun`, each with its own reducer. A flag read from a variable or the DOM passes, and files under a `tests/` folder are not checked.
- `studio/no-discarded-save-outcome` reports a `yield* generations.save(…)` that stands as a statement of its own: a save answers a `SaveOutcome`, and a use case that never reads it announces a change that may not have happened. Bind the outcome, save through `saveLiveRecord`, or wrap the save in `Effect.asVoid`. Files under a `tests/` folder are not checked, since a test's save arranges its case.
- `studio/no-status-literal-in-sql` reports a `sql` template that compares a `status` column, or the status of a JSON body, with a quoted literal (`=`, `==`, `<>`, `!=`, `IS`, `IN`, `CASE … WHEN`, in either order) outside the Site's `live-generation-rows.ts` and its migrations; `liveGenerationRows(sql)` and the statuses of the transition table, bound with `sql.in`, replace it.
- `studio/require-settle-call` reports a command that settles its call with a hand-written `Effect.match` or one of its variants instead of `settleCall`.
- `studio/require-user-scoped-sql` reports a statement of a per-user SQL adapter that does not name `user_id`; one scoped elsewhere or global carries `studio-allow-unscoped-sql`.

## Development

Writing a rule follows [`AGENTS.md`](AGENTS.md).
