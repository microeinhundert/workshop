import { assert, layer } from '@effect/vitest';
import { Effect, Predicate } from 'effect';
import { CliError } from 'effect/cli';

import { COMMAND_PLATFORM, runLauncher } from '#tests/helpers/signing-runs.ts';

// The tests run in the folder of this package, which is not the Launcher's.
layer(COMMAND_PLATFORM)('Launcher command, outside the Launcher’s folder', (it) => {
  it.effect.each([{ name: 'package' }, { name: 'fetch-voice' }])('$name says where to run it', ({ name }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runLauncher([name]));

      assert.isTrue(Predicate.hasProperty(failure, CliError.userMessage));
      assert.include(failure.message, 'does not hold the Launcher: run the command in projects/perihelion/apps/launcher.');
    });
  });
});
