import { assert, describe, it } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { machineOn } from '#src/features/reports/api/machine-names.ts';

/**
 * What the Launcher learns of a machine whose programs answer as given, a Mac where no other system is named.
 */
const learnedFrom = Effect.fnUntraced(function* (answer: (line: string) => ProcessAnswer, system: string = 'darwin') {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  return yield* Effect.provideService(machineOn(system), ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer));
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

describe('machineOn', () => {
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

  it.effect('asks Linux for the name the computer shows and for the account, whose whole name stands before a comma', () => {
    return Effect.gen(function* () {
      const { computer, person } = yield* learnedFrom((line) => {
        if (String.includes(line, 'hostnamectl --pretty')) {
          return printing('Ada’s Workstation\n');
        }

        return printing('ada:x:1000:1000:Ada Lovelace,Room 1,,:/home/ada:/bin/bash\n');
      }, 'linux');

      assert.strictEqual(computer, 'Ada’s Workstation');
      assert.strictEqual(person, 'Ada Lovelace');
    });
  });

  it.effect('knows no person on Linux where the database holds no such account', () => {
    return Effect.gen(function* () {
      const { person } = yield* learnedFrom((line) => {
        if (String.includes(line, 'getent')) {
          return failing('');
        }

        return printing('Ada’s Workstation\n');
      }, 'linux');

      assert.strictEqual(person, '');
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
