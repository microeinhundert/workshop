import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Exit, Fiber, FileSystem, pipe, String } from 'effect';

import { targetIgnoreWarning } from '#src/features/rules/api/target-ignore.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { writingAs } from '#tests/helpers/writing-as.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('targetIgnoreWarning interrupted', (it) => {
  it.effect('ends interrupted, not with the warning, when the fiber is interrupted while the exclude file is written and the write dies on its way out', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      yield* git(folder, ['init', '--quiet']);

      const writing = yield* Deferred.make<void>();

      const crashing = yield* writingAs(() => {
        return Deferred.succeed(writing, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => {
            return Effect.die('the disk vanished mid-write');
          }),
        );
      });

      const { lines, value: exit } = yield* capturedLogs(
        Effect.gen(function* () {
          const fiber = yield* targetIgnoreWarning(folder, '.claude/rules', 'info-exclude').pipe(Effect.provideService(FileSystem.FileSystem, crashing), Effect.forkChild);

          yield* Deferred.await(writing).pipe(
            Effect.timeoutOrElse({
              duration: Duration.seconds(10),
              orElse: () => {
                return Effect.die('the exclude file was never written: the gate of the test, the write that signals it, was not reached');
              },
            }),
          );

          yield* Fiber.interrupt(fiber);

          return yield* Fiber.await(fiber);
        }),
      );

      assert.isTrue(Exit.hasInterrupts(exit));

      assert.isFalse(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('exclude_file_append_died'));
        }),
      );
    });
  });
});
