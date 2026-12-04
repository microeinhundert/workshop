import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Result, String, Tuple } from 'effect';

/**
 * The third-party packages `@effect/platform-node` brings that no export of the kit needs, each by a text only its
 * modules hold: `undici` (behind the package's HTTP client), `ws` (its WebSocket modules) and the Redis client (its
 * Redis module, a peer dependency npm installs on its own). `alwaysBundle` inlines whatever an entry reaches, so a
 * re-export of a whole package carries them into the bundle.
 */
const UNNEEDED_PACKAGES = [Tuple.make('undici', 'SqliteCacheStore'), Tuple.make('ws', 'WebSocketServer'), Tuple.make('redis', 'RESP3')];

layer(NodeServices.layer)('Bundled dependencies', (it) => {
  it.effect("holds no undici, ws or Redis client, which only @effect/platform-node's network modules import", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const dist = path.join(import.meta.dirname, '..', '..', 'dist');

      const files = yield* fileSystem.readDirectory(dist, {
        recursive: true,
      });

      const texts = yield* Effect.forEach(
        Array.filter(files, String.endsWith('.mjs')),
        (file) => {
          return fileSystem.readFileString(path.join(dist, file));
        },
        {
          concurrency: 1,
        },
      );

      const bundled = Array.filterMap(UNNEEDED_PACKAGES, ([name, marker]) => {
        if (!Array.some(texts, String.includes(marker))) {
          return Result.failVoid;
        }

        return Result.succeed(name);
      });

      assert.deepStrictEqual(bundled, []);
    });
  });
});
