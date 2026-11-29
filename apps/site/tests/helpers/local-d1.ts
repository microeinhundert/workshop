import type { D1Database } from '@cloudflare/workers-types';
import { type FileTree, temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';
import { getPlatformProxy } from 'wrangler';

/**
 * The test Worker: one unpersisted D1 database bound as `DB`, as the Wrangler configuration a file holds.
 */
const LOCAL_WORKER: FileTree = {
  'wrangler.json': {
    compatibility_date: '2026-11-01',
    compatibility_flags: ['enable_request_signal'],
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
 * Starts workerd with the Worker configured at the given path, disposed with the calling scope.
 */
const platformProxy = (configPath: string) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return getPlatformProxy<{
        readonly DB: D1Database;
      }>({
        configPath,
        persist: false,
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
  const proxy = yield* platformProxy(path.join(directory, 'wrangler.json'));

  return proxy.env.DB;
});
