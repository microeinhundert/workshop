import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { signalProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';

import { leftProgram } from '#tests/helpers/left-program.ts';

// Real processes, which the test clock does not move on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('A stand-in engine program', (it) => {
  it.effect('fails the test at once where it ends before it started, saying so', () => {
    return Effect.gen(function* () {
      const defect = yield* leftProgram({
        before: 'exit 3;',
        switches: [],
      }).pipe(
        Effect.as(''),
        Effect.catchDefect((cause) => {
          return Effect.succeed(globalThis.String(cause));
        }),
      );

      assert.strictEqual(defect, 'The stand-in engine program ended before it started, by no signal');
    });
  });

  it.effect('fails the test where it has not started in time, saying so', () => {
    return Effect.gen(function* () {
      const defect = yield* leftProgram({
        before: 'sleep 30;',
        startLimit: Duration.millis(300),
        switches: [],
      }).pipe(
        Effect.as(''),
        Effect.catchDefect((cause) => {
          return Effect.succeed(globalThis.String(cause));
        }),
      );

      assert.strictEqual(defect, 'The start of the stand-in engine program did not end within 300ms of real time');
    });
  });

  it.effect('fails the test where a process of its group outlives it past the limit, saying so', () => {
    return Effect.gen(function* () {
      const { ended, id } = yield* leftProgram({
        // A process that ignores SIGTERM, so that the spawner ends the rest of the group only after its grace, a
        // second.
        before: "(trap '' TERM; exec sleep 30) > /dev/null 2>&1 &",
        endLimit: Duration.millis(300),
        switches: [],
      });

      // The sleep the shell left behind, which only its group's id reaches.
      yield* Effect.addFinalizer(() => {
        return Effect.orDie(
          signalProcess({
            group: true,
            id,
            signal: 'SIGKILL',
          }),
        );
      });
      yield* signalProcess({
        group: false,
        id,
        signal: 'SIGKILL',
      });

      const defect = yield* ended.pipe(
        Effect.catchDefect((cause) => {
          return Effect.succeed(globalThis.String(cause));
        }),
      );

      assert.strictEqual(defect, 'The end of the stand-in engine program and its process group did not end within 300ms of real time');
    });
  });

  it.effect('runs in a turn of its own, so that no test ends the program of another', () => {
    return Effect.gen(function* () {
      const first = yield* leftProgram({
        switches: [],
      });

      const second = yield* leftProgram({
        switches: [],
      });

      assert.notStrictEqual(first.turn, second.turn);
    });
  });
});
