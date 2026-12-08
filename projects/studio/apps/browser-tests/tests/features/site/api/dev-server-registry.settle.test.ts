import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, Exit, FileSystem, Layer, Option, PlatformError, Predicate, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { settleEntry } from '#src/features/site/api/dev-server-registry.ts';

/**
 * The group the entry names, which the case never signals.
 */
const GROUP = 1;

/**
 * The log lines of the warning for a group that answers only refusals.
 */
const unsignallableLogs = Effect.gen(function* () {
  const lines = yield* TestConsole.logLines;

  return Array.filter(lines, (line) => {
    return Predicate.hasProperty(line, 'message') && line.message === 'dev_server_group_unsignallable';
  });
});

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('Settling the entry of a dev server group', (it) => {
  it.effect('logs a group that answers only refusals once and drops its file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const file = `${folder}/entry.json`;

      yield* fileSystem.writeFileString(file, '{}');
      yield* settleEntry(file, GROUP, 'unsignallable');

      const logged = yield* unsignallableLogs;
      const exists = yield* fileSystem.exists(file);

      assert.strictEqual(logged.length, 1);
      assert.isFalse(exists);
    });
  });

  it.effect('logs nothing while the file stays, so the next run logs it instead', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const file = `${folder}/entry.json`;

      yield* fileSystem.writeFileString(file, '{}');

      const stuck = FileSystem.make({
        ...fileSystem,
        remove: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'remove',
              module: 'FileSystem',
            }),
          );
        },
      });

      const exit = yield* settleEntry(file, GROUP, 'unsignallable').pipe(Effect.provideService(FileSystem.FileSystem, stuck), Effect.exit);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('PlatformError'));
      const logged = yield* unsignallableLogs;
      const exists = yield* fileSystem.exists(file);

      assert.strictEqual(logged.length, 0);
      assert.isTrue(exists);
    });
  });
});
