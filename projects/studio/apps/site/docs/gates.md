# Gates and test runs

Read this before running lint, format, tests or coverage for a change to the Site or a package it imports. `npm run check` at the repository root is the full gate; while working, run the gates only where the change reaches, once per change, not after every edit.

## Format and lint

- Format and lint the changed files, not their folders (a folder takes far longer): `npx vp fmt <files>` (the files from `git diff --name-only --relative`); `npx effect-tsgo --tsrs-lint vp lint <files>` in the package the files belong to, with paths relative to it, or from anywhere `npm run -s lint --prefix <package dir> -- <files>`. The repository root holds no lint configuration, so a lint run from it stops (`refuseRootLint`, `packages/oxlint-config/src/app/check-wrapper.ts`) instead of passing the files unchecked.
- Lint fixes come first, formatting after (a fixer writes code the formatter re-wraps): `npx effect-tsgo --tsrs-lint vp lint --fix <files>`, then `npx vp fmt <files>`. To apply fixes until the output settles, `npm run lint:fix -- @microeinhundert/studio-site` in `packages/oxlint-config`, which runs the formatter itself.
- Files of several packages, or outside the package (`AGENTS.md`, `.agents/`), are formatted in one command from the repository root with root-relative paths: `vp fmt` rejects a path with `..`.
- A changed test is type-checked with `npx effect-tsgo tsc -p tsconfig.node.json` (`tsconfig.app.json` covers `src/` only) or the whole `npm run -s typecheck`.

## Tests

- `npx vp test run <test files>` runs the files that cover the changed modules. In the Site `npm run test:changed` runs every test file that imports a file changed since the last commit: about 2 min for a change to a shared module, seconds for a leaf, so start it in the background (a foreground tool call ends after 120 s).
- The model checks (`tests/**/*.model.test.ts`, which run `everystate` over the TLA+ models of `tooling/models/`) are left out of the default run (`exclude` in `vite.config.ts`), so `npx vp test run <file>.model.test.ts` finds no test file: run one with `npx vp test run --config model-checks.config.ts <file>`, or all of them with `npm run test:models`.
- The Site's `npm run test:coverage` takes about 3 min on 4 cores of a loaded cloud session (about 1.2 times the plain run of 2.3 min: its Istanbul provider instruments only the Site's `src/`, `coverage.provider` in `vite.config.ts`). It is CI's gate; run it in the background, not before every change.
- Coverage of changed modules alone: name them as the include, one `--coverage.include` each (it replaces the package's own), through the package's script: `npm run test:coverage -- run --coverage.include=src/shared/lib/unindent.ts tests/shared/lib/unindent.test.ts` in `packages/effect-kit`, or `npm run -s test:coverage --prefix <package dir> -- run --coverage.include=<source file> <test files>`. The script is `HOUSE_COVERAGE=true vp test` (`HOUSE_COVERAGE`, read as `COVERAGE` of `@microeinhundert/oxlint-config/coverage-run`, turns coverage on in the package's `vite.config.ts` and, in the Site, its 30 s test timeout); arguments after `--` read as they would after `vp test` (the `coverage-scripts` Check of `packages/repository-checks` fails on a script of any other form).
- Thresholds (90% of lines and branches) are checked against the included modules only, so a subset run exits 1 when those files stay below 90%; `--coverage.thresholds.lines=0 --coverage.thresholds.branches=0` turns the check off to read the table alone. Without the include, every module of `src/` the tests do not reach counts as uncovered.
- `npm run browser-tests -- verify` or `capture` only for a change to what they measure (a page's look, accessibility, scripts or stylesheets).
