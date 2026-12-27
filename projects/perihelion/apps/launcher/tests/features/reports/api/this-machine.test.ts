import { assert, describe, it } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';

/**
 * What the Launcher learns of a machine whose programs answer as given.
 */
const learnedFrom = Effect.fnUntraced(function* (answer: (line: string) => ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  return yield* Effect.provideService(thisMachine, ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer));
});

/**
 * Answers as a Mac with names, but for the program of this name.
 */
const answeredBut = (program: string, answer: ProcessAnswer) => {
  return (line: string) => {
    if (String.includes(line, program)) {
      return answer;
    }

    return printing('Ada Lovelace\n');
  };
};

describe('thisMachine', () => {
  it.effect('asks the Mac for the whole name of the person and for the name the computer shows', () => {
    return Effect.gen(function* () {
      const { computer, person } = yield* learnedFrom(answeredBut('scutil', printing('Ada’s MacBook Pro\n')));

      assert.strictEqual(computer, 'Ada’s MacBook Pro');
      assert.strictEqual(person, 'Ada Lovelace');
    });
  });

  it.effect.each([
    {
      answer: UNSTARTABLE,
      title: 'that is not there',
    },
    {
      answer: failing('ComputerName: not set\n'),
      title: 'that fails',
    },
  ])('goes without the name of a program $title, and keeps the other', ({ answer }) => {
    return Effect.gen(function* () {
      const { computer, home, person } = yield* learnedFrom(answeredBut('scutil', answer));

      assert.strictEqual(computer, '');
      assert.strictEqual(person, 'Ada Lovelace');
      assert.isNotEmpty(home);
    });
  });

  it.effect('waits a second at most for programs that never answer', () => {
    return Effect.gen(function* () {
      const learning = yield* Effect.forkChild(
        learnedFrom(() => {
          return HANGING;
        }),
      );

      yield* TestClock.adjust(Duration.seconds(1));

      const { computer, person } = yield* Fiber.join(learning);

      assert.strictEqual(computer, '');
      assert.strictEqual(person, '');
    });
  });
});
