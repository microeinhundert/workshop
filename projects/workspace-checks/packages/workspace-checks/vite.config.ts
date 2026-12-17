import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { Record } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import manifest from './package.json' with { type: 'json' };

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build is held to the
    // same rules.
    files: ['src/app/bin.ts', 'src/app/supported-environment.ts', 'bin/workspace-checks.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // The library's entry modules re-export what the package offers, each named once, as every kit's do.
    files: ['src/app/workspace-checks.ts', 'src/app/testing.ts', 'src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-encoding.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
];

/**
 * The packages the bundle and its declarations may import: the manifest's dependencies, Effect and
 * `@effect/platform-node`. Every other package, the unpublished workspace packages included, is bundled.
 */
const RUNTIME_DEPENDENCIES = Record.keys(manifest.dependencies);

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
    // dependencies, so a Check that imports Effect from `./effect` gets the copy the bin loaded. The workspace packages
    // are devDependencies, which `vp pack` bundles, code and declarations, without being told; `onlyImport` fails the
    // build where the bundle or a declaration would import any package but a dependency.
    deps: {
      onlyImport: RUNTIME_DEPENDENCIES,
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
      'effect/encoding': 'src/app/effect-encoding.ts',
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
    // Hands the tests what is wrong with the bundle, so a run without the `pretest` build stops on a stale `dist/`.
    globalSetup: ['tests/helpers/bundle-freshness.ts', 'tests/helpers/compile-cache-isolation.ts'],
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // The bin's suites start the bundled bin and each Check's suite makes git repositories, which takes seconds while a
    // workspace-wide run loads the machine.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
