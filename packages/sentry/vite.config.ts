import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    exemptions: [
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
      {
        // The package is the client of Sentry.
        files: ['src/**'],
        rules: {
          'house/vendor-module-name': [
            'error',
            {
              subjects: ['sentry'],
            },
          ],
        },
      },
    ],
  }),
);
