import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array, Config, Effect, Option, pipe } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * One override of the lint configuration.
 */
type Override = NonNullable<OxlintConfig['overrides']>[number];

/**
 * Whether an override of the preset applies to tests.
 */
const isTestOverride = (override: Override): boolean => {
  return Array.contains(override.files, 'tests/**');
};

/**
 * The preset's exemptions for tests, applied to this package's source: every module of `src/` is test support that
 * other packages' tests import, so it takes the same test APIs and relaxations as a test.
 */
const TEST_SUPPORT_EXEMPTIONS = Array.flatMap(STUDIO_LINT.overrides ?? [], (override) => {
  return pipe(
    Option.liftPredicate(override, isTestOverride),
    Option.map((test) => {
      return {
        ...test,
        files: ['src/**'],
      };
    }),
    Option.toArray,
  );
});

/**
 * Test support where an Effect replacement or a house rule does not apply, each with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The suite of `assertNoMount` starts its scenes: a mount it asserts absent must stay unacknowledged, which the end
    // check of `HtmlScene.make` would fail on. `renderedView` starts the scene of the view it renders for a test and reads
    // its defect without that end check, so that a defect fails the test with the message the view threw.
    files: ['src/features/views/lib/rendered-view.ts', 'tests/features/views/lib/scene-mounts.test.ts'],
    rules: {
      'studio/no-scene-start': 'off',
    },
  },
  {
    // Effect defines `Metric.MetricRegistry` as a native `Map`, so a test's fresh registry is constructed as one.
    files: ['src/features/logs/lib/metric-registry.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'Map';
        }),
      ],
    },
  },
  {
    // A git hook that runs the tests sets `GIT_DIR` in the test process's own environment; the test of `git` sets it the
    // same way, for its scope, to show the helper does not inherit it.
    files: ['tests/shared/lib/hermetic-git.test.ts'],
    rules: {
      'effecttsgo/process-env-in-effect': 'off',
      'eslint/no-restricted-properties': 'off',
      'studio/no-mutation': 'off',
    },
  },
  {
    // The test clock that `forkUntilSleeping` watches implements Effect's `Clock`, whose interface has the unsafe
    // readers of the time, and forwards them to the test clock it wraps.
    files: ['src/shared/lib/sleeping-fiber.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': 'off',
    },
  },
  {
    // Test PNGs need synchronous deflate and CRC-32, which neither Effect nor purejsimage exposes.
    files: ['src/features/images/lib/png-images.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:zlib'],
        },
      ],
    },
  },
];

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), ...TEST_SUPPORT_EXEMPTIONS, ...PACKAGE_EXEMPTIONS],
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of it.
    coverage: {
      enabled: COVERAGE,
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
    unstubGlobals: true,
  },
});
