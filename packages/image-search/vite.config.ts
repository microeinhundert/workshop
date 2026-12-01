import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Config, Effect } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The package's Oxlint configuration: the Studio's shared preset, and the unsafe variants it needs with their reasons.
 */
const IMAGE_SEARCH_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  overrides: [
    ...(STUDIO_LINT.overrides ?? []),
    {
      // The capture window counts in Berlin's calendar: its zone is built once, from an id every runtime knows.
      files: ['src/shared/model/capture-window.ts'],
      rules: {
        'studio/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['DateTime.zoneMakeNamedUnsafe'],
          },
        ],
      },
    },
    {
      // Tests build fixtures at fixed instants, which reads no clock, and of sizes written as byte-size constants (see the
      // house rules).
      files: ['tests/**'],
      rules: {
        'studio/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['ByteSize.toNumberUnsafe', 'DateTime.makeUnsafe'],
          },
        ],
      },
    },
  ],
};

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

export default defineConfig({
  lint: IMAGE_SEARCH_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of it.
    coverage: {
      enabled: COVERAGE,
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          exclude: ['tests/**/*.live.test.ts'],
          include: ['tests/**/*.test.ts'],
          // Test files of one worker share a module graph; a test keeps its state in its own scope or resets it.
          isolate: false,
          name: 'unit',
        },
      },
      // The live smoke suites reach the providers over the network, so only `npm run test:live` runs them, outside
      // `npm run check`; the coverage run, which takes no `--project` flag, has no such project.
      ...(COVERAGE
        ? []
        : [
            {
              extends: true,
              test: {
                include: ['tests/**/*.live.test.ts'],
                name: 'live',
                // A live search may take as long as its deadline and more; this bounds each test, which a `layer` option
                // does not (it bounds the layer's hooks only).
                testTimeout: 30_000,
              },
            },
          ]),
    ],
  },
});
