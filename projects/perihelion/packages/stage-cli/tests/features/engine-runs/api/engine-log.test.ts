import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';

import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';

layer(NodeServices.layer)('readRunLog', (it) => {
  it.effect('ends every line as a Mac does, also of a log the engine wrote on Linux', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* fileSystem.makeTempFileScoped();

      yield* fileSystem.writeFileString(file, 'LogInit: one\r\nLogInit: two\n');

      const log = yield* readRunLog(file);

      assert.strictEqual(log, 'LogInit: one\nLogInit: two\n');
    });
  });

  it.effect('names the file that is not there', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(readRunLog('/no/such/run.log'));

      assert.include(failure.message, 'The engine left no readable log /no/such/run.log: ');
    });
  });
});
