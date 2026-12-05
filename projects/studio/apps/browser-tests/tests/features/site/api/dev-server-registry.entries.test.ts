import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { DevServerEntrySchema, entryFile, reapLeftoverDevServers, recordedCommand } from '#src/features/site/api/dev-server-registry.ts';
import { runTool } from '#src/shared/api/tool-run.ts';

/**
 * The id of a run that is gone: above the largest id Linux hands out, so no process has it.
 */
const GONE_RUNNER = '2147483000';

/**
 * The port the case's dev server pretends to listen on, which only names its entry.
 */
const PORT = 1;

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Naming and clearing the entries of the dev servers', (it) => {
  it.effect('keeps the entries of two runs on one port apart', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const folder = path.join(parent, 'entries');

      const location = {
        folder,
        port: PORT,
      };

      yield* runTool('sh', ChildProcess.make('sh', recordedCommand(location, ['true'], '111')));
      yield* runTool('sh', ChildProcess.make('sh', recordedCommand(location, ['true'], '222')));

      const remaining = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual(Array.sort(remaining, String.Order), ['1-111.json', '1-222.json']);
    });
  });

  it.effect('records the id of this process as the owner when none is given', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fileSystem.makeTempDirectoryScoped();
      const folder = path.join(parent, 'entries');
      const id = yield* ownProcessId;

      const location = {
        folder,
        port: PORT,
      };

      yield* runTool('sh', ChildProcess.make('sh', recordedCommand(location, ['true'])));

      const file = yield* entryFile({
        ...location,
        owner: id,
      });

      const text = yield* fileSystem.readFileString(file);
      const entry = yield* Schema.decodeEffect(DevServerEntrySchema)(text);

      assert.strictEqual(entry.owner, id);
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
