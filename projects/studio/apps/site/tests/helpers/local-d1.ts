import type { D1Database } from '@cloudflare/workers-types';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';
import { getPlatformProxy } from 'wrangler';

/**
 * The test Worker: one unpersisted D1 database bound as `DB`, as the Wrangler configuration a file holds.
 */
const LOCAL_WORKER: FileTree = {
  'wrangler.json': {
    compatibility_date: '2026-11-01',
    d1_databases: [
      {
        binding: 'DB',
        database_id: 'studio-test',
        database_name: 'studio-test',
      },
    ],
    name: 'studio-test',
  },
};

/**
 * Where workerd keeps the database: nowhere, or in the files of a directory that a later workerd reads again.
 */
type Persistence =
  | false
  | {
      readonly path: string;
    };

/**
 * Starts workerd with the Worker configured at the given path, keeping its database as the persistence says, disposed
 * with the calling scope.
 */
const platformProxy = (configPath: string, persist: Persistence) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return getPlatformProxy<{
        readonly DB: D1Database;
      }>({
        configPath,
        persist,
      });
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.dispose();
      });
    },
  );
};

/**
 * A fresh, unpersisted D1 database served by workerd, as Miniflare runs D1 for `vp dev`, closed with the calling
 * scope. Tests use it only where the D1 runtime itself is under test, since starting workerd takes a moment.
 */
export const localD1 = Effect.gen(function* () {
  const path = yield* Path.Path;
  const directory = yield* temporaryDirectory(LOCAL_WORKER);
  const proxy = yield* platformProxy(path.join(directory, 'wrangler.json'), false);

  return proxy.env.DB;
});

/**
 * A D1 database whose files stay in a temporary directory, as the effect that starts a workerd on them and answers the
 * database binding, which the scope of each start closes: running it again after that scope closed is a restart of the
 * Worker on the data the first run left. The files go with the calling scope.
 */
export const restartableD1 = Effect.map(
  Effect.all([Path.Path, temporaryDirectory(LOCAL_WORKER)], {
    concurrency: 1,
  }),
  ([path, directory]) => {
    return Effect.map(
      platformProxy(path.join(directory, 'wrangler.json'), {
        path: path.join(directory, 'state'),
      }),
      (proxy) => {
        return proxy.env.DB;
      },
    );
  },
);
