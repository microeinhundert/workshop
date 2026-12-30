import { assert, layer } from '@effect/vitest';
import { failing, HANGING, printedBy, type ProcessAnswer, scriptedSpawner, type StartedProcess, structuredLogs, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Function, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { machineOn } from '#src/features/reports/api/machine-names.ts';

/**
 * What the log says once the Launcher has asked a Mac whose programs all answer as given, a second later.
 */
const loggedOf = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const learning = yield* machineOn('darwin').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(answer))), printedBy, Effect.forkChild);

  yield* TestClock.adjust(Duration.seconds(1));

  const { logLines } = yield* Fiber.join(learning);

  return logLines;
});

/**
 * The lines that say of both names that they are not known.
 */
const unknownFor = (reason: string) => {
  return [
    {
      annotations: {
        program: '/usr/sbin/scutil',
        reason,
      },
      message: 'reports_name_unknown',
    },
    {
      annotations: {
        program: '/usr/bin/id',
        reason,
      },
      message: 'reports_name_unknown',
    },
  ];
};

// A test console per case, so each reads only what its own machine logged.
layer(structuredLogs, {
  buildPerTest: true,
})('the log of a machine asked for its names', (it) => {
  it.effect.each([
    {
      answer: HANGING,
      title: 'does not answer within a second',
    },
    {
      answer: UNSTARTABLE,
      title: 'is not there',
    },
  ])('names each program that $title', ({ answer }) => {
    return Effect.gen(function* () {
      const lines = yield* loggedOf(answer);

      assert.sameDeepMembers([...lines], unknownFor('ToolFailed'));
    });
  });

  it.effect('says nothing of a machine that has no such name', () => {
    return Effect.gen(function* () {
      const lines = yield* loggedOf(failing('ComputerName: not set\n'));

      assert.deepStrictEqual(lines, []);
    });
  });
});
