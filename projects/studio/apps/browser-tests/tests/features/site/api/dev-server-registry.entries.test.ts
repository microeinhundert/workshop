import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Number, Option, Path, Schema, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { DevServerEntrySchema, entryFile, recordedLines } from '#src/features/site/api/dev-server-recording.ts';
import { reapLeftoverDevServers } from '#src/features/site/api/dev-server-registry.ts';

/**
 * The id of a run that is gone: above the largest id Linux hands out, so no process has it.
 */
const GONE_RUNNER = '2147483000';

/**
 * The port the case's dev server pretends to listen on, which only names its entry.
 */
const PORT = 1;

/**
 * A shell that prints its own id and ends.
 */
const printsItsId = ChildProcess.make('sh', ['-c', 'echo $$'], {
  forceKillAfter: Duration.seconds(1),
  stdin: 'ignore',
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Naming and clearing the entries of the dev servers', (it) => {
  it.effect('keeps the entries of two runs on one port apart', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const folder = path.join(parent, 'entries');

      yield* Stream.runDrain(
        recordedLines(
          {
            folder,
            owner: 111,
            port: PORT,
          },
          printsItsId,
        ),
      );

      yield* Stream.runDrain(
        recordedLines(
          {
            folder,
            owner: 222,
            port: PORT,
          },
          printsItsId,
        ),
      );

      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(Array.sort(remaining, String.Order), ['1-111.json', '1-222.json']);
    });
  });

  it.effect('records the id of the spawned process as the group and the given run as the owner', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const owner = yield* ownProcessId;

      const location = {
        folder: path.join(parent, 'entries'),
        owner,
        port: PORT,
      };

      const lines = yield* Stream.runCollect(recordedLines(location, printsItsId));
      const file = yield* entryFile(location);
      const text = yield* fileSystem.readFileString(file);
      const entry = yield* Schema.decodeEffect(DevServerEntrySchema)(text);

      assert.deepStrictEqual(Array.map(lines, Number.parse), [Option.some(entry.group)]);
      assert.strictEqual(entry.owner, owner);
    });
  });

  it.effect('fails the start, and records nothing, when the entry cannot be written', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const blocker = path.join(parent, 'entries');

      yield* fileSystem.writeFileString(blocker, 'a file where the folder should be');

      const failure = yield* Stream.runDrain(
        recordedLines(
          {
            folder: blocker,
            owner: 1,
            port: PORT,
          },
          printsItsId,
        ),
      ).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'PlatformError');
    });
  });

  it.effect('removes the temporary file of a writer that is gone and keeps that of one that runs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const id = yield* ownProcessId;

      yield* fileSystem.writeFileString(path.join(folder, `.1.${GONE_RUNNER}.tmp`), '{');
      yield* fileSystem.writeFileString(path.join(folder, `.1.${id}.tmp`), '{');
      yield* reapLeftoverDevServers(folder);

      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(remaining, [`.1.${id}.tmp`]);
    });
  });
});
