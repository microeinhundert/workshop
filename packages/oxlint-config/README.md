# @microeinhundert/oxlint-config

This package is the Oxlint configuration for the TypeScript packages of this workspace. It contains the house rules (the `house` Oxlint plugin) and the shared preset (`HOUSE_PRESET`). The package is private.

## Usage

Add the dependency, make the `vite.config.ts` with `packageConfig`, and use the `house-lint` bin as the `lint` script:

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

To fix files, use the same wrapper: `npx effect-tsgo --tsrs-lint vp lint --fix <files>`. Do not run `vp lint --fix` alone. A fix applies every fixable rule in the files, so read the whole diff. [Scripts](docs/scripts.md) says how `house-lint`, `lint:rule` and `lint:fix` run and exit.

## Reference

Each entry of the `exports` map is documented in its module. The names of these entries do not say enough:

- **`./rule-tester`** loads the test runner, so a rule module must not import it. `RuleTester` reports its cases through the global `describe` and `it`. Run the tests of your own rules in a separate Vitest project with `globals: true`, and exclude those files from the other project.
- **`./pre-effect-module`** contains `PRE_EFFECT_MODULE_RULES`, for a module that must not import Effect. An example is the check of the platform and the Node.js version in a bin. Use it as `{ files: [...], rules: PRE_EFFECT_MODULE_RULES }` with a comment that says why.
- **`./comment-wrap`** and **`./suppression-comments`** are for checks outside Oxlint. With them, both sides use one width and one list.

If a rule crashes, it reports one diagnostic on that file. It then does nothing for the rest of the run.

## Limits

The rules match the forms that this workspace writes, not every form that the language allows. A rule can miss code in an unusual form ([Accepted gaps](docs/accepted-gaps.md)). Write the usual form.

## Development

Contributors read [`AGENTS.md`](AGENTS.md), which says how to add and test a rule.
