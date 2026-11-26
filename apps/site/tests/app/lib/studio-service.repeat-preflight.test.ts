import { assert, layer } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { withoutBflConnection } from '#tests/helpers/bfl-connection.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the repeat a test asks for.
 */
const REPEAT = RequestIdSchema.make('repeat-1');

layer(applicationLayer, {
  buildPerTest: true,
})('Repeating a generation that cannot be submitted', (it) => {
  it.effect('leaves the original listed on its own, paying nothing', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const failure = yield* Effect.flip(
        withoutBflConnection(
          app.repeat({
            ...ref,
            repeatRequestId: REPEAT,
          }),
        ),
      );

      const { generations } = yield* app.listGenerations({});
      assert.strictEqual(failure._tag, 'ConnectionRequiredError');
      assert.deepStrictEqual(Array.map(generations, Struct.get('requestId')), [ref.requestId]);
      yield* expectSubmissions(1);
    });
  });
});
