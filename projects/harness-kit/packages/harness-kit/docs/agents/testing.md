# Testing

What holds for every package is in [Running tests](../../../../../../docs/conventions/tests.md#running-tests); this is what the kit adds.

- **The build**: the package's scripts run `tooling/pack/build-if-stale.ts` first, and a test run builds in the global setup `tests/helpers/bundle-build.ts`.
  - Builds go through `ensureKitBuilt` (`tooling/pack/ensure-built.ts`, which runs the shared one of `@microeinhundert/bundle-freshness`, `packages/bundle-freshness/` at the repository root, with this kit's `BUNDLE` of `tooling/pack/bundle-config.ts`) under a lock, so runs that start together build once.
  - The freshness tooling and the build lock, with their model checks, live in that package; this kit holds only its configuration, its adapters and the checks of its own (`dist/files.txt`).
  - Under `HARNESS_KIT_TEST_NO_BUILD=true` the bundled-bin tests stop with `dist is not current, run build`.
- **Typecheck**: `npm run typecheck` is one `effect-tsgo tsc -p tsconfig.json` of this package alone (the repository's `npm run typecheck` is the turbo run of every package, which builds the kit first and takes minutes). It reads the kit's own types, imported by its name, from the declarations of `dist/`, which the step before it keeps current; a bare `effect-tsgo` skips that step, and reports a type error in the root `harness.config.ts` (`TS2322`) on a stale `dist/`.
- **The bundled bin**: the tests that run `dist/` stop on a bundle older than its sources, which the content hashes in `dist/sources.sha256` tell, not file times.
- **A case near the call stack's edge** (a line nested hundreds of times, a list of thousands of words) runs through the bundled bin, one line per process, as in `tests/app/cli.main-checkout-edges.test.ts`: how deep a line may nest depends on what the process parsed before, so an in-process row passes in the suite and is false in the hook. An in-process row nests well below each shape's edge.
- **GitHub's recorded answers** need `jq` on the machine: the first case of `tests/app/cli.repository-config.github-answers.test.ts` hands them to the Policy's own filters through it, in place of the one built into `gh`. Without it, the case fails with "GitHub did not say which branch".
- **A script a test spawns** (the startup test's reference work): `tests/fixtures/spawned/` has the lint override of the bin's stand-in (`PRE_EFFECT_MODULE_RULES` in `vite.config.ts`, so loops, mutation and `JSON` are allowed). It imports nothing of the kit (it loads Effect's core, as most of a hook does); `runReferenceCpuIn` runs it.
- **A rewritten configuration**: a test changes a project's configuration with `rewriteConfig` (`tests/helpers/config-files.ts`), which refuses to replace a configuration module the project already holds: write the new configuration as JSON, into a new project (`configProject`), or under a new name passed with `--config`.

## Proving a proposed configuration

The tests of the kit copy the repository's `harness.config.ts` with the modules of `tooling/harness/`. With `HARNESS_KIT_TEST_CONFIG=<folder>`, an absolute path, they take both from that folder instead, at their paths from the repository root, so a proposed text runs through the `cli.repository-config` suites and the startup test before it is in place.

- Run them from the package (`npm test`, `npx vp test run <file>`): Turborepo hands its tasks no variable they do not declare, so a run from the repository root would test the configuration in place instead.
- A module of the configuration is imported by a relative path with its `.ts` ending: a `#…` subpath resolves through `package.json`, which the deny rules do not protect.
