import { type Exemptions, HOUSE_CHAI_CONFIG, HOUSE_COVERAGE, houseLint } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { Record } from 'effect';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

import manifest from './package.json' with { type: 'json' };
import { RELEASE_KIT_RULES } from './tooling/lint/release-kit-rules.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build, and the kit
    // launcher it runs, are held to the same rules.
    files: ['src/app/bin.ts', 'src/app/supported-environment.ts', 'bin/release-kit.mjs', 'bin/kit-launcher.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // A Deployment's statuses are written in one module, which checks the table of status transitions first.
    files: ['src/**'],
    rules: {
      'release-kit/only-lane-deployment-writes-statuses': 'error',
    },
  },
  {
    // The one module that writes a Deployment's status (`advance`, `markRejected`).
    files: ['src/features/steps/lib/lane-deployment.ts'],
    rules: {
      'release-kit/only-lane-deployment-writes-statuses': 'off',
    },
  },
  {
    // A file is digested as it is read, and Effect's `Digest` takes its content whole.
    files: ['src/shared/api/content-digest.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:crypto'],
        },
      ],
    },
  },
  {
    // What an upload holds in memory is read from Node, which no Effect service tells.
    files: ['tests/helpers/held-memory.ts'],
    rules: {
      'no-restricted-globals': 'off',
    },
  },
  {
    // What release-kit does is release from GitHub Actions to npm what Changesets versioned, and it knows no other
    // forge, registry or versioning; its adapters still say whose they are.
    files: ['src/**'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['changesets', 'github', 'npm'],
        },
      ],
    },
  },
  {
    // Two adapters of Changesets that do not say so in their names; they wait for their renames (#3021).
    files: ['src/shared/api/changelog-file.ts', 'src/shared/api/version-script.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

/**
 * The packages the bundle and its declarations may import: the manifest's dependencies. Every other package, the
 * unpublished workspace packages release-kit imports included, is bundled.
 */
const RUNTIME_DEPENDENCIES = Record.keys(manifest.dependencies);

export default defineConfig({
  // The shared preset with release-kit's own rules (the `release-kit` plugin in `tooling/lint/`) and this package's
  // exemptions.
  lint: houseLint(PACKAGE_EXEMPTIONS, withRulePlugins(HOUSE_PRESET, [RELEASE_KIT_RULES])),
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
    chaiConfig: HOUSE_CHAI_CONFIG,
    // The bin's entry modules run only in the bin (`tests/app/cli.test.ts` runs it). The settings are the house ones
    // but `include`, which each project names below.
    coverage: {
      ...HOUSE_COVERAGE,
      exclude: ['src/app/bin.ts', 'src/app/cli.ts'],
    },
    // The model checks run `everystate` for up to a minute each; `npm run test:models` runs them
    // (`model-checks.config.ts`).
    exclude: [...configDefaults.exclude, 'tests/**/*.model.test.ts'],
    // Builds a bundle that is missing or stale, under the build lock, and hands the tests what is wrong with it
    // (`tests/helpers/bundle-freshness.ts`); every bin the run spawns keeps its compile cache in a folder of the run's
    // own (`tests/helpers/compile-cache-isolation.ts`), not in the package's tree, where it would change the sources.
    globalSetup: ['tests/helpers/bundle-freshness.ts', 'tests/helpers/compile-cache-isolation.ts'],
    isolate: false,
    // Each project names its own `include`: an array of the top level is concatenated into every project that extends
    // it, so a top-level `include` would run every test file in the `lint-rules` project as well.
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
