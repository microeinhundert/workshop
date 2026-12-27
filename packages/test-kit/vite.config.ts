import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { Array, Option, pipe } from 'effect';
import { defineConfig } from 'vite-plus';

/**
 * One override of the lint configuration.
 */
type Override = Exemptions[number];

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
const TEST_SUPPORT_EXEMPTIONS = Array.flatMap(HOUSE_PRESET.overrides ?? [], (override) => {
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
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The suite of `assertNoMount` starts its scenes: a mount it asserts absent must stay unacknowledged, which the end
    // check of `HtmlScene.make` would fail on. `renderedView` starts the scene of the view it renders for a test and
    // reads its defect without that end check, so that a defect fails the test with the message the view threw.
    files: ['src/features/views/lib/rendered-view.ts', 'tests/features/views/lib/scene-mounts.test.ts'],
    rules: {
      'house/no-scene-start': 'off',
    },
  },
  {
    // Effect defines `Metric.MetricRegistry` as a native `Map`, so a test's fresh registry is constructed as one.
    files: ['src/features/metrics/lib/metric-registry.ts'],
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
    // `forkUntilSleeping` reads the test clock's pending sleeps with `TestClock.stateUnsafe()`, which has no safe
    // variant; it reads them inside `Effect.sync`.
    files: ['src/shared/lib/sleeping-fiber.ts'],
    rules: {
      'house/no-unsafe-effect-apis': 'off',
    },
  },
  {
    // A clock of a test answers from the clock it stands in for, and a clock's own readings are synchronous.
    files: ['src/shared/lib/stepped-clock.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['.currentTimeMillisUnsafe', '.monotonicTimeNanosUnsafe'],
        },
      ],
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

export default defineConfig(
  packageConfig({
    exemptions: [...TEST_SUPPORT_EXEMPTIONS, ...PACKAGE_EXEMPTIONS],
  }),
);
