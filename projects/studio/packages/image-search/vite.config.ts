import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The package's Oxlint configuration: the house preset, and the unsafe variants it needs with their reasons.
 */
const IMAGE_SEARCH_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [
    ...(HOUSE_PRESET.overrides ?? []),
    {
      // `MAX_ORIGINAL_BYTES` is loaded by the browser too, so it is a count of bytes rather than
      // `ByteSize.mebibytes(32)`, whose module would add to the browser bundle; its test holds it to 32 MiB.
      files: ['src/shared/model/snapshot-download-target.ts'],
      rules: {
        'house/no-byte-arithmetic': 'off',
      },
    },
    {
      // The capture window counts in Berlin's calendar: its zone is built once, from an id every runtime knows.
      files: ['src/shared/model/capture-window.ts'],
      rules: {
        'house/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['DateTime.zoneMakeNamedUnsafe'],
          },
        ],
      },
    },
    {
      // Tests build fixtures at fixed instants, which reads no clock, and of sizes written as byte-size constants (see
      // the house rules).
      files: ['tests/**'],
      rules: {
        'house/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['ByteSize.toNumberUnsafe', 'DateTime.makeUnsafe'],
          },
        ],
      },
    },
  ],
};

export default defineConfig({
  lint: IMAGE_SEARCH_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it.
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
          // The model checks run `everystate`; `npm run test:models` runs them (`model-checks.config.ts`).
          exclude: ['tests/**/*.live.test.ts', 'tests/**/*.model.test.ts'],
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
                // A live search may take as long as its deadline and more; this bounds each test, which a `layer`
                // option does not (it bounds the layer's hooks only).
                testTimeout: 30_000,
              },
            },
          ]),
    ],
  },
});
