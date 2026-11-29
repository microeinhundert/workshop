import { assert, layer } from '@effect/vitest';
import { answerNext } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Ref, Struct } from 'effect';

import { Images } from '#src/features/drafts/model/image-store.ts';
import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { withoutBflConnection } from '#tests/helpers/bfl-connection.ts';
import { CAPTION, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';
import { failingLastWrite } from '#tests/helpers/failing-last-write.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * Request ID of the repeat a test asks for.
 */
const REPEAT = RequestIdSchema.make('repeat-1');

/**
 * A completed generation whose layout asks for the scene face to be blurred, so a repeat of it masks the scene.
 */
const completedWithFaceBox = Effect.gen(function* () {
  const setup = yield* prepared;
  yield* setup.app.update({
    boxes: [REPLACEMENT_ROW],
    draftId: setup.draft.id,
    prompt: CAPTION,
  });
  yield* setup.app.generate(setup.ref);
  yield* setup.app.poll(setup.ref);

  return setup;
});

layer(applicationLayer, {
  buildPerTest: true,
})('Repeating a generation that cannot be submitted', (it) => {
  it.effect('leaves the original listed on its own, paying nothing', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const failure = yield* app
        .repeat({
          ...ref,
          repeatRequestId: REPEAT,
        })
        .pipe(withoutBflConnection, Effect.flip);

      const { generations } = yield* app.listGenerations({});
      assert.strictEqual(failure._tag, 'ConnectionRequiredError');
      assert.deepStrictEqual(Array.map(generations, Struct.get('requestId')), [ref.requestId]);
      yield* expectSubmissions(1);
    });
  });

  it.effect('leaves the original listed on its own when it is interrupted while masking the scene', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completedWithFaceBox;
      const { ports } = yield* ApplicationFixture;
      answerNext(ports.faceMask.blur, () => {
        return Effect.interrupt;
      });

      yield* Effect.exit(
        app.repeat({
          ...ref,
          repeatRequestId: REPEAT,
        }),
      );

      const { generations } = yield* app.listGenerations({});
      assert.deepStrictEqual(Array.map(generations, Struct.get('requestId')), [ref.requestId]);
    });
  });

  it.effect('leaves the original listed on its own, paying nothing, when claiming the repeat fails', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { ports } = yield* ApplicationFixture;
      const failing = new SqlGenerationGroups(userRecords(failingLastWrite(ports.groupMemberships.database), OWNER));

      yield* app
        .repeat({
          ...ref,
          repeatRequestId: REPEAT,
        })
        .pipe(Effect.provideService(GroupMemberships, failing), Effect.flip);

      const { generations } = yield* app.listGenerations({});
      assert.deepStrictEqual(Array.map(generations, Struct.get('requestId')), [ref.requestId]);
      yield* expectSubmissions(1);
    });
  });

  it.effect('reads each reference once for one repeat', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { ports } = yield* ApplicationFixture;
      const reads = yield* Ref.make(0);

      const counted = Images.of({
        ...ports.images,
        get: (id) => {
          return Effect.andThen(
            Ref.update(reads, (count) => {
              return count + 1;
            }),
            ports.images.get(id),
          );
        },
      });

      yield* app
        .repeat({
          ...ref,
          repeatRequestId: REPEAT,
        })
        .pipe(Effect.provideService(Images, counted));

      const count = yield* Ref.get(reads);
      assert.strictEqual(count, 2);
    });
  });
});
