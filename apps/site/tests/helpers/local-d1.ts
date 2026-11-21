import type { D1Database } from '@cloudflare/workers-types';
import { Effect, FileSystem, Path, Schema } from 'effect';
import { getPlatformProxy } from 'wrangler';

/**
 * The Wrangler configuration of a Worker that binds one local D1 database as `DB`.
 */
const LocalWorkerSchema = Schema.fromJsonString(
  Schema.Struct({
    compatibility_date: Schema.String,
    d1_databases: Schema.Array(
      Schema.Struct({
        binding: Schema.String,
        database_id: Schema.String,
        database_name: Schema.String,
      }),
    ),
    name: Schema.String,
  }),
);

/**
 * Encodes a Wrangler configuration as the JSON text of its file.
 */
const encodeLocalWorker = Schema.encodeEffect(LocalWorkerSchema);

/**
 * The test Worker: one unpersisted D1 database bound as `DB`.
 */
const LOCAL_WORKER: typeof LocalWorkerSchema.Type = {
  compatibility_date: '2026-11-01',
  d1_databases: [
    {
      binding: 'DB',
      database_id: 'studio-test',
      database_name: 'studio-test',
    },
  ],
  name: 'studio-test',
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
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fileSystem.makeTempDirectoryScoped();
  const configPath = path.join(directory, 'wrangler.json');
  const config = yield* encodeLocalWorker(LOCAL_WORKER);

  yield* fileSystem.writeFileString(configPath, config);

  const proxy = yield* platformProxy(configPath);

  return proxy.env.DB;
});
