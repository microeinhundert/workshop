import { assert, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { DraftIdSchema, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { removeStored } from '#tests/helpers/bucket.ts';
import { resultKey } from '#tests/helpers/storage-keys.ts';

/**
 * Runs a use case for a user who has not connected a BFL key.
 */
const withoutBflConnection = Effect.fn('withoutBflConnection')(function* <Value, Failure, Requirements>(useCase: Effect.Effect<Value, Failure, Requirements>) {
  const fixture = yield* ApplicationFixture;

  return yield* useCase.pipe(
    Effect.provideService(
      Credentials,
      Credentials.of({
        ...fixture.ports.credentials,
        get: Effect.succeedNone,
      }),
    ),
  );
});

layer(applicationLayer, {
  buildPerTest: true,
})('Typed use case failures', (it) => {
  it.effect('identifies a missing draft as a resource lookup failure', () => {
    return Effect.gen(function* () {
      const app = yield* StudioService;

      const failure = yield* Effect.flip(
        app.read({
          draftId: DraftIdSchema.make('missing'),
        }),
      );

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('identifies missing composition images as a reference failure', () => {
    return Effect.gen(function* () {
      const app = yield* StudioService;
      const draft = yield* app.create();

      const failure = yield* Effect.flip(app.generate(generationRef(draft.id, 'request')));

      assert.strictEqual(failure._tag, 'MissingReferenceError');
    });
  });

  it.effect('identifies an unfinished generation as a state failure', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);

      const failure = yield* Effect.flip(app.result(ref));

      assert.strictEqual(failure._tag, 'GenerationNotReadyError');
    });
  });

  it.effect('identifies a missing BFL connection before submission', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;

      const failure = yield* Effect.flip(withoutBflConnection(app.generate(ref)));

      assert.strictEqual(failure._tag, 'ConnectionRequiredError');
    });
  });

  it.effect('identifies a missing stored result separately from generation state', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const wire = yield* Schema.encodeEffect(GenerationRefSchema)(ref);
      yield* removeStored(fixture.ports.bucket, resultKey(wire));

      const failure = yield* Effect.flip(app.result(ref));

      assert.strictEqual(failure._tag, 'ResultUnavailableError');
    });
  });
});
