import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { commandFailed } from '#src/shared/model/command-failed.ts';

describe('commandFailed', () => {
  it.effect('reports a failure a command cannot recover from as the command not finishing, with the reason', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        commandFailed('plan')({
          message: 'the manifest folder is missing',
        }),
      );

      assert.strictEqual(failure.message, 'plan could not finish: the manifest folder is missing');
      assert.strictEqual(failure.output, '');
    });
  });
});
