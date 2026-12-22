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

Lint fixes run through the same wrapper, never a bare `vp lint --fix`, which stops with a message naming the command: `npx effect-tsgo --tsrs-lint vp lint --fix <files>`. A fix applies every fixable rule in the files, so review the whole diff.

## Reference

Entries of the package, each named by what it is and kept for the reason given; no entry exposes a source file by its path:

- `./rule-kit`: the barrel of the helpers a project's own rules are built from (`rulePlugin`, the AST predicates and reference readers, `mirroredSources`); imported by the lint-rules packages and rule plugins.
- `./plugin`: the Oxlint plugin with the house rules, loaded by Oxlint through `jsPlugins` of the preset.
- `./package-config`, `./preset`, `./rule-plugins`, `./effect-replacements`, `./pre-effect-module`, `./performance-kernel`: loaded by the `vite.config.ts` of each package, which is read by Vite and Oxlint; each is the one value or function a configuration takes.
- `./comment-wrap`: the width a comment line keeps and the fill that `house/max-comment-width` wraps a comment with, for a check of comments in a language Oxlint does not read, so both keep one number and one way to wrap.
- `./check-wrapper`: loaded by the root `vite.config.ts` by a dynamic import, to refuse a root lint run.
- `./rule-tester`: its own entry for the test runner it loads (`vite-plus/test`), which a rule module must not pull in; a lint-rules package's tests import it. `RuleTester` reports its cases through the global `describe` and `it`, so the tests of a lint-rules package (or of a package's own rules) run in a Vitest project of their own with `globals: true` in the package's `vite.config.ts`, and the package's other Vitest project leaves those files out; a package that adds a rule of its own copies that two-project shape.

- `house-lint`: the bin behind every package's `lint` script. It runs Oxlint through the `effect-tsgo` wrapper and ends with one line, `Lint passed: 0 problems.` or `Lint failed with exit code <n>: the problems are listed above.`, so a clean run differs from one that never started. When the report holds a name or module TypeScript cannot resolve (`TS2304 Cannot find name`, `TS2307 Cannot find module`, …), a line above the failure lists each one with its place, since the `no-unsafe-*` and `effecttsgo(…)` reports at those places follow from it.
  - With `--fix` it first lints once and refuses to fix (`Lint fix refused: …`) when a file cannot be parsed. One pass of Oxlint applies one fix per place, so it repeats the fix until the report stops changing, which also applies a fix that another one made way for (merged imports that still need sorting).
  - A fix Oxlint offers only as a suggestion (`typescript/no-import-type-side-effects`, an orphaned import) needs `--fix-suggestions`, which `npm run lint:fix` passes.
- `@microeinhundert/oxlint-config/preset`: `HOUSE_PRESET`, the rules and overrides every package starts from.
- `@microeinhundert/oxlint-config/pre-effect-module`: `PRE_EFFECT_MODULE_RULES`, an override for a module that may not import Effect (a bin's check of the platform and Node version, which runs on whatever Node starts it). It turns off every rule that asks for Effect in place of the language's own arrays, strings, numbers and errors. Use it as `{ files: [...], rules: PRE_EFFECT_MODULE_RULES }` with a comment saying why those files may not import Effect.
- `@microeinhundert/oxlint-config/performance-kernel`: `PERFORMANCE_KERNEL_RULES`, an override lifting the loop, mutation and readonly-type rules and the limits on size, depth and complexity, for a module that fills typed buffers in place and where the immutable form was measured an order of magnitude slower. The override carries a comment with the measurement.
- `@microeinhundert/oxlint-config/package-config`: `packageConfig`, a package's whole Vite configuration from its exemptions, its preset when it adds rule plugins, the files it leaves out of lint (`ignorePatterns`, such as a vendored folder), its own test settings and any other Vite settings (`pack`); `houseLint` and `houseTest`, its lint and test halves, for a configuration that assembles its own; `HOUSE_COVERAGE`, the coverage of `npm run test:coverage` (`HOUSE_COVERAGE=true`: on for the run, 90% of the lines, branches and functions of `src/`), which a package spreads with its own `exclude`; `HOUSE_CHAI_CONFIG`, which shows compared values whole in a failed assertion's message and which `houseTest` sets, for a configuration that writes its own test settings. No configuration reads the variable itself.
- A rule that crashes is reported once, as one diagnostic on the file being linted, with its cause first, and does nothing for the rest of the run, instead of printing its stack for every file.
- `npm run lint:rule -- <rule...> [package...]` (in `packages/oxlint-config`) lists what the named rules report across the workspace, as `<path>:<line>:<column> <message>`, packages named by package name. `npm run lint:fix -- [package...]` applies every lint fix and formatting in the named packages (all without a name), repeating until the report stops changing. `lint:rule` prints its progress per package to standard error, `--quiet` leaves it out. A run over every package takes about two minutes: run it in the background with its output in a file, or name the packages. `--help` gives the usage of both.

## Limits

The rules match the spellings this workspace writes, not every spelling the language allows, so a rule can miss code in an unusual form. In particular a rule does not follow a `const` alias of a module or member (`const run = Effect.runPromise`), a destructuring of a module or a global (`const { runPromise } = Effect`) or a computed member (`Effect['runPromise']`), and a rule that allows a call does not recognise it under such a spelling either and reports it. Write the plain spelling.

## Development

Adding a rule, testing it and the traps of the rule code are in [`AGENTS.md`](AGENTS.md). Fixture packages for rule tests are described in [`tests/fixtures/README.md`](tests/fixtures/README.md).
