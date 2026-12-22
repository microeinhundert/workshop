import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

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
