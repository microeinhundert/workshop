import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, HANGING } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Function } from 'effect';
import { TestClock } from 'effect/testing';

import { applyPatch, unpackEntries } from '#src/features/plugin/api/plugin-tools.ts';
import { PluginUnusable } from '#src/features/plugin/model/plugin-failures.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { LANTERN } from '#tests/helpers/stand-in-plugin-source.ts';

/**
 * How long either program may take.
 */
const DEADLINE = Duration.minutes(5);

// Each program runs by itself here: in a whole fetch, the timers of the download come before the one these cases wait
// for, and a clock moved past one of those leaves the program without an end.
layer(NodeServices.layer)('The programs that set a plugin up', (it) => {
  it.effect.each([
    {
      program: '/usr/bin/unzip',
      step: unpackEntries(LANTERN, 'plugin.zip', 'Lantern'),
    },
    {
      program: '/usr/bin/patch',
      step: applyPatch(LANTERN, 'lantern.patch', 'Lantern'),
    },
  ])('stops $program where it does not end', ({ program, step }) => {
    return Effect.gen(function* () {
      const run = yield* forkUntilSleeping(withScriptedProcesses(step, Function.constant(HANGING)), DEADLINE);

      yield* TestClock.adjust(DEADLINE);

      const { result } = yield* Fiber.join(run);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, PluginUnusable);
      assert.include(failure.message, `${program} had not finished after 5m`);
    });
  });
});
