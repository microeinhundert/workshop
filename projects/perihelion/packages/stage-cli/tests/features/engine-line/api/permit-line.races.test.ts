import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, pipe, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { gatedFileSystem, stopOf } from '#tests/helpers/gated-file-system.ts';
import { filesIn, holding, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

layer(NodeServices.layer)('A fair permit line when requests race', (it) => {
  it.effect('lets a request that raised its permit while another took its turn take it back and wait behind that one', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const beforeRaise = yield* stopOf;

      const fileSystem = yield* gatedFileSystem((call, path, made) => {
        if (call === 'rename' && pipe(path, String.includes('.permit'))) {
          return Effect.andThen(beforeRaise.stand, made);
        }

        return made;
      });

      /**
       * The quicker one, which arrived a moment before the slow one and wrote its ticket after the slow one's look.
       */
      const quicker = Effect.gen(function* () {
        yield* beforeRaise.reached;
        yield* TestClock.setTime(0);
        yield* holding(line, 'quicker', started);
        yield* beforeRaise.letOn;
      });

      yield* TestClock.setTime(1);
      yield* Effect.forkChild(Effect.andThen(quicker, Effect.never));
      yield* withPermit(
        line,
        requestOf('slow'),
      )(Ref.update(started, Array.append('slow'))).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), (slow) => {
        return forkUntilSleeping(slow, line.checkInterval);
      });

      const ran = yield* Ref.get(started);
      const files = yield* filesIn(folder);
      const endings = Array.map(files, String.replace(/^\d+-\w+/u, ''));

      assert.deepStrictEqual(ran, ['quicker']);
      assert.sameMembers(endings, ['.permit', '.ticket', '.ticket']);
    });
  });
});
