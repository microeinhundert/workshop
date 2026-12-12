import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: {
    ...HOUSE_PRESET,
    overrides: [
      ...(HOUSE_PRESET.overrides ?? []),
      {
        // The client, the tracer and the id generator run inside the Tracer, Logger and ErrorReporter callbacks, which
        // Effect calls synchronously outside any effect, so they read the clock and the random service directly; the
        // client turns a clock reading it already took into a DateTime, which cannot be out of range.
        files: ['src/shared/lib/sentry-client.ts', 'src/shared/lib/sentry-client-state.ts', 'src/shared/lib/sentry-random.ts', 'src/shared/lib/sentry-tracer.ts'],
        rules: {
          'house/no-unsafe-effect-apis': [
            'error',
            {
              allow: ['DateTime.makeUnsafe', '.currentTimeMillisUnsafe', '.nextDoubleUnsafe'],
            },
          ],
        },
      },
    ],
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it.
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
