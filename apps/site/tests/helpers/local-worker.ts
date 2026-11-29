import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path, type Schema } from 'effect';
import { createTestHarness } from 'wrangler';

/**
 * The file of the test Worker's module inside its temporary directory.
 */
const WORKER_MODULE = 'worker.js';

/**
 * The file of the test Worker's Wrangler configuration inside its temporary directory.
 */
const WORKER_CONFIG = 'wrangler.json';

/**
 * What a test Worker is started with: its module's source and the `vars` bindings its `env` holds.
 */
export interface LocalWorkerOptions {
  readonly bindings?: Readonly<Record<string, Schema.Json>>;
  readonly source: string;
}

/**
 * Writes the Worker's module and its Wrangler configuration into a temporary directory, removed with the calling scope,
 * and returns the configuration's path.
 */
const workerConfigIn = Effect.fnUntraced(function* (source: string) {
  const path = yield* Path.Path;

  const directory = yield* temporaryDirectory({
    [WORKER_CONFIG]: {
      compatibility_date: '2026-11-01',
      main: WORKER_MODULE,
      name: 'studio-test',
    },
    [WORKER_MODULE]: source,
  });

  return path.join(directory, WORKER_CONFIG);
});

/**
 * Starts workerd with the Worker at `configPath` and the given `vars` through Wrangler's test harness, which stops it
 * when the calling scope closes.
 */
const startedHarness = (configPath: string, vars: Readonly<Record<string, Schema.Json>>) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      return createTestHarness({
        workers: [
          {
            configPath,
            vars,
          },
        ],
      });
    }).pipe(
      Effect.tap((harness) => {
        return Effect.promise(() => {
          return harness.listen();
        });
      }),
    ),
    (harness) => {
      return Effect.promise(() => {
        return harness.close();
      });
    },
  );
};

/**
 * Starts workerd with the Worker the options describe, closed with the calling scope: `fetchText` sends it a request and
 * reads the body of its answer.
 */
export const localWorker = Effect.fnUntraced(function* ({ bindings = {}, source }: LocalWorkerOptions) {
  const configPath = yield* workerConfigIn(source);
  const harness = yield* startedHarness(configPath, bindings);

  return {
    fetchText: (url: string) => {
      return Effect.promise(() => {
        return harness.fetch(url).then((response) => {
          return response.text();
        });
      });
    },
  };
});
