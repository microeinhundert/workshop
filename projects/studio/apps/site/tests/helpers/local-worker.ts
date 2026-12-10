import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';
import { createTestHarness } from 'wrangler';

/**
 * A Worker entry of Wrangler's test harness that takes variable bindings.
 */
interface WorkerWithVars {
  /**
   * The variable bindings of the Worker.
   */
  readonly vars?: unknown;
}

/**
 * The `vars` bindings Wrangler's test harness takes, in its own JSON type: Miniflare's `Json` arrays are mutable, so
 * Effect's readonly `Schema.Json` is not assignable to it.
 */
type WorkerVars = NonNullable<Extract<NonNullable<Parameters<typeof createTestHarness>[0]>['workers'][number], WorkerWithVars>['vars']>;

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
  readonly bindings?: WorkerVars;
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
 * The test harness for the Worker at `configPath` with the given `vars`, closed with the calling scope; it is not
 * listening yet, so closing it is registered before anything can fail.
 */
const harnessOf = (configPath: string, vars: WorkerVars) => {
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
    }),
    (harness) => {
      return Effect.promise(() => {
        return harness.close();
      });
    },
  );
};

/**
 * Starts workerd with the Worker the options describe, closed with the calling scope: `fetchText` sends it a request
 * and reads the body of its answer.
 */
export const localWorker = Effect.fnUntraced(function* ({ bindings = {}, source }: LocalWorkerOptions) {
  const configPath = yield* workerConfigIn(source);
  const harness = yield* harnessOf(configPath, bindings);

  yield* Effect.promise(() => {
    return harness.listen();
  });

  return {
    fetchText: (url: string) => {
      return Effect.promise((signal) => {
        return harness
          .fetch(url, {
            signal,
          })
          .then((response) => {
            return response.text();
          });
      });
    },
  };
});
