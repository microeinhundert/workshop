import { assert, describe, it } from '@effect/vitest';
import { PROCESS_GRACE, ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut } from '@microeinhundert/effect-kit';
import { Array, Effect, Fiber, Option, Ref } from 'effect';
import { ChildProcess } from 'effect/process';
import { TestClock } from 'effect/testing';

import { failing, HANGING, LOST, printing, scriptedSpawner, signalled, type StartedProcess, UNSTARTABLE } from '#src/shared/lib/scripted-spawner.ts';
import { COMMAND, DEADLINE, failedRun, plainRun } from '#tests/helpers/spawner-runs.ts';

describe('Scripted spawner', () => {
  it.effect('answers each command by its line and records what it started', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const spawner = scriptedSpawner(started, (line) => {
        if (line !== 'tool --flag value') {
          return failing('no such tool');
        }

        return printing('ok');
      });

      const other = ChildProcess.make('other', [], {
        cwd: '/work',
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      });

      const first = yield* plainRun(COMMAND, spawner);
      const second = yield* plainRun(other, spawner);
      const recorded = yield* Ref.get(started);

      const lines = Array.map(recorded, ({ line }) => {
        return line;
      });

      assert.deepStrictEqual([first.exitCode, first.stdout], [0, 'ok']);
      assert.deepStrictEqual([second.exitCode, second.stderr], [1, 'no such tool']);
      assert.deepStrictEqual(lines, ['tool --flag value', 'other']);
      assert.deepStrictEqual(recorded[1]?.cwd, Option.some('/work'));
    });
  });

  it.effect('records the grace each command asks for once stopped, none for one that sets none', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const spawner = scriptedSpawner(started, () => {
        return printing('');
      });

      // oxlint-disable-next-line house/require-child-process-force-kill -- the stand-in must record a command that sets no grace.
      const ungraced = ChildProcess.make('plain', [], {
        stdin: 'ignore',
      });

      yield* plainRun(COMMAND, spawner);
      yield* plainRun(ungraced, spawner);

      const recorded = yield* Ref.get(started);

      const graces = Array.map(recorded, ({ forceKillAfter }) => {
        return forceKillAfter;
      });

      assert.deepStrictEqual(graces, [PROCESS_GRACE, undefined]);
    });
  });

  it.effect('fails to start the command an answer says cannot be started, and still records the attempt', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const spawner = scriptedSpawner(started, (line) => {
        if (line !== 'tool --flag value') {
          return printing('ok');
        }

        return UNSTARTABLE;
      });

      const other = ChildProcess.make('other', [], {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      });

      const failure = yield* failedRun(spawner);
      const second = yield* plainRun(other, spawner);
      const recorded = yield* Ref.get(started);

      const lines = Array.map(recorded, ({ line }) => {
        return line;
      });

      assert.instanceOf(failure.reason, ProcessNotStarted);
      assert.strictEqual(second.stdout, 'ok');
      assert.deepStrictEqual(lines, ['tool --flag value', 'other']);
    });
  });

  it.effect('starts the command an answer says is lost, whose exit is never observed', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const spawner = scriptedSpawner(started, () => {
        return LOST;
      });

      const failure = yield* failedRun(spawner);
      const recorded = yield* Ref.get(started);

      assert.instanceOf(failure.reason, ProcessLost);
      assert.lengthOf(recorded, 1);
    });
  });

  it.effect('ends a process by the signal an answer names, and never ends one that hangs', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const signalledSpawnerOfAnswer = scriptedSpawner(started, () => {
        return signalled('SIGKILL');
      });

      const hangingSpawnerOfAnswer = scriptedSpawner(started, () => {
        return HANGING;
      });

      const signalledRun = yield* failedRun(signalledSpawnerOfAnswer);
      const hangingRun = yield* Effect.forkChild(failedRun(hangingSpawnerOfAnswer));

      yield* TestClock.adjust(DEADLINE);

      const timedOut = yield* Fiber.join(hangingRun);

      assert.instanceOf(signalledRun.reason, ProcessSignalled);
      assert.instanceOf(timedOut.reason, ProcessTimedOut);
    });
  });
});
