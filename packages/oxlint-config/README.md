# @microeinhundert/oxlint-config

The house Oxlint configuration: the house rules (the `house` Oxlint plugin) and the shared preset (`HOUSE_PRESET`) that a TypeScript package of this workspace lints with. It is private.

## Usage

A package adds the dependency, builds its `vite.config.ts` with `packageConfig` and runs the `house-lint` bin as its `lint` script:

```ts
import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    // Exempt files where a rule does not apply, with the reason.
    exemptions: [{ files: ['src/**'], rules: { 'house/no-throw': 'off' } }],
  }),
);
```

```json
{ "scripts": { "lint": "house-lint" } }
```

Lint fixes run through the same wrapper, never a bare `vp lint --fix`: `npx effect-tsgo --tsrs-lint vp lint --fix <files>`. A fix applies every fixable rule in the files, so review the whole diff. [Scripts](docs/scripts.md) says how `house-lint`, `lint:rule` and `lint:fix` run and exit.

## Reference

Each entry of the `exports` map is documented in its module. Three have a use their name does not tell:

- **`./rule-tester`** is an entry of its own for the test runner it loads, which a rule module must not pull in. `RuleTester` reports its cases through the global `describe` and `it`, so the tests of a package's own rules run in a Vitest project of their own with `globals: true`, and the package's other Vitest project leaves those files out.
- **`./pre-effect-module`** holds `PRE_EFFECT_MODULE_RULES`, for a module that may not import Effect (a bin's check of the platform and Node version, which runs on whatever Node starts it). Use it as `{ files: [...], rules: PRE_EFFECT_MODULE_RULES }` with a comment saying why.
- **`./comment-wrap`** and **`./suppression-comments`** are read by checks outside Oxlint, so that both sides keep one width and one list.

A rule that crashes is reported once, as one diagnostic on the file being linted, and does nothing for the rest of the run.

## Limits

The rules match the spellings this workspace writes, not every spelling the language allows, so a rule can miss code in an unusual form ([Accepted gaps](docs/accepted-gaps.md)). Write the plain spelling.

## Development

Adding a rule, testing it and the traps of the rule code are in [`AGENTS.md`](AGENTS.md).
