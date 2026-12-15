import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { Record } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { configDefaults } from 'vite-plus/test/config';

import manifest from './package.json' with { type: 'json' };
import { RELEASE_KIT_RULES } from './tooling/lint/release-kit-rules.ts';
import { RELEASE_KIT_WRITES_PLUGIN } from './tooling/lint/release-kit-writes-plugin.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build is held to the
    // same rules.
    files: ['src/app/bin.ts', 'src/app/supported-environment.ts', 'bin/release-kit.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // A Deployment's statuses are written in one module, which checks the table of status transitions first.
    files: ['src/**'],
    rules: {
      'release-kit-writes/only-lane-deployment-writes-statuses': 'error',
    },
  },
  {
    // The one module that writes a Deployment's status (`advance`, `markRejected`).
    files: ['src/features/steps/lib/lane-deployment.ts'],
    rules: {
      'release-kit-writes/only-lane-deployment-writes-statuses': 'off',
    },
  },
];

/**
 * The packages the bundle and its declarations may import: the manifest's dependencies. Every other package, the
 * unpublished workspace packages release-kit imports included, is bundled.
 */
const RUNTIME_DEPENDENCIES = Record.keys(manifest.dependencies);

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules,
 * release-kit's architecture rule (the `release-kit` plugin in `tooling/lint/`) and this package's exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...withRulePlugins(HOUSE_PRESET, [RELEASE_KIT_RULES, RELEASE_KIT_WRITES_PLUGIN.config('./tooling/lint/release-kit-writes-plugin.ts')]),
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // The workspace packages release-kit uses are devDependencies, which `vp pack` bundles, code and declarations,
    // without being told, since they are not published; Effect, `@effect/platform-node` and the Changesets packages
    // stay the published package's dependencies. `onlyImport` fails the build where the bundle or a declaration would
    // import any package but a dependency.
    deps: {
      onlyImport: RUNTIME_DEPENDENCIES,
    },
    // The library's declarations beside its bundle (`release-kit.d.mts`), emitted from `tsconfig.declarations.json`,
    // whose program is `src/` alone.
    dts: {
      tsconfig: 'tsconfig.declarations.json',
    },
    entry: {
      cli: 'src/app/bin.ts',
      'release-kit': 'src/app/release-kit.ts',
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
    // The model checks run `everystate` for up to a minute each; `npm run test:models` runs them
    // (`model-checks.config.ts`).
    exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
    // Builds a bundle that is missing or stale, under the build lock, and hands the tests what is wrong with it
    // (`tests/helpers/bundle-freshness.ts`); every bin the run spawns keeps its compile cache in a folder of the run's
    // own (`tests/helpers/compile-cache-isolation.ts`), not in the package's tree, where it would change the sources.
    globalSetup: ['tests/helpers/bundle-freshness.ts', 'tests/helpers/compile-cache-isolation.ts'],
    include: ['tests/**/*.test.ts'],
    isolate: false,
    projects: [
      {
        extends: true,
        test: {
          exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts', 'tests/tooling/lint/**'],
          include: ['tests/**/*.test.ts'],
          name: 'suites',
        },
      },
      {
        extends: true,
        test: {
          // Oxlint's RuleTester reports every rule case through the global `describe` and `it`.
          globals: true,
          include: ['tests/tooling/lint/**/*.test.ts'],
          name: 'lint-rules',
        },
      },
    ],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
