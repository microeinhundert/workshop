import { Effect } from 'effect';

import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * Runs a use case for a user who has not connected a BFL key.
 */
export const withoutBflConnection = Effect.fn('withoutBflConnection')(function* <Value, Failure, Requirements>(useCase: Effect.Effect<Value, Failure, Requirements>) {
  const applicationFixture = yield* ApplicationFixture;

  return yield* useCase.pipe(
    Effect.provideService(
      Credentials,
      Credentials.of({
        ...applicationFixture.ports.credentials,
        get: Effect.succeedNone,
      }),
    ),
  );
});
