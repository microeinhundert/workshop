import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The sources import `@microeinhundert/kit-foundation`, `@microeinhundert/effect-kit` and
    // `@microeinhundert/workspaces`, none of them a runtime dependency: each is a devDependency that the package's
    // build bundles (`BUNDLED_WORKSPACES`), as every kit that builds on them does, and
    // `tests/app/workspace-checks.bundle.test.ts` fails when the build imports one. The rule tells so from a manifest
    // that publishes only the build (`files`), which this private package does not declare until publishing is decided
    // (ADR 0030).
    files: ['src/**/*.ts'],
    rules: {
      'house/declared-dependencies': 'off',
    },
  },
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build is held to the
    // same rules.
    files: ['src/app/bin.ts', 'bin/workspace-checks.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // The library's entry modules re-export what the package offers, each named once, as every kit's do.
    files: ['src/app/workspace-checks.ts', 'src/app/testing.ts', 'src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
];

/**
 * The workspace packages the build bundles, code and declarations, since they are not published: the bundle imports
 * only Effect and `@effect/platform-node`, its dependencies.
 */
const BUNDLED_WORKSPACES = [/^@microeinhundert\/effect-kit(?:\/|$)/u, /^@microeinhundert\/kit-foundation(?:\/|$)/u, /^@microeinhundert\/workspaces(?:\/|$)/u];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with this package's
 * exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // Every entry in one run, so the entries share the bundle's chunks; Effect and `@effect/platform-node` stay
    // dependencies, so a Check that imports Effect from `./effect` gets the copy the bin loaded.
    deps: {
      alwaysBundle: BUNDLED_WORKSPACES,
      dts: {
        alwaysBundle: BUNDLED_WORKSPACES,
      },
    },
    // Each entry's declarations beside its bundle (`<name>.d.mts`), emitted from `tsconfig.declarations.json`, whose
    // program is `src/` alone.
    dts: {
      tsconfig: 'tsconfig.declarations.json',
    },
    entry: {
      cli: 'src/app/bin.ts',
      effect: 'src/app/effect.ts',
      'effect/cli': 'src/app/effect-cli.ts',
      'effect/platform-node': 'src/app/effect-platform-node.ts',
      'effect/process': 'src/app/effect-process.ts',
      'effect/testing': 'src/app/effect-testing.ts',
      testing: 'src/app/testing.ts',
      'workspace-checks': 'src/app/workspace-checks.ts',
    },
    format: 'esm',
    platform: 'node',
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it but the bin's entry modules, which run only in the bin (`tests/app/cli.test.ts` runs it).
    coverage: {
      enabled: COVERAGE,
      exclude: ['src/app/bin.ts', 'src/app/cli.ts'],
      include: ['src/**/*.ts'],
      provider: 'v8',
      // A failing suite still prints the coverage table and the thresholds it misses, so one run shows both.
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // The bin's suites start the bundled bin and each Check's suite makes git repositories, which takes seconds while a
    // workspace-wide run loads the machine.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
