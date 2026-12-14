import { assert, layer } from '@effect/vitest';
import { recordedCalls } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { Generation } from '#src/features/generations/model/generation.ts';
import { MAX_GROUP_MEMBERS } from '#src/features/generations/model/group-request.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { startedGroup } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the addition a test makes.
 */
const ADDITION = RequestIdSchema.make('more');

/**
 * Resolutions of every submission the provider received, in submission order.
 */
const submittedResolutions = ApplicationFixture.useSync((applicationFixture) => {
  return Array.map(recordedCalls(applicationFixture.generator.submit), ([submission]) => {
    return submission.resolution;
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Adding images to a group', (it) => {
  it.effect('submits as many images as the addition asks for into the group', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);

      const group = yield* app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 2,
      });

      assert.strictEqual(group.count, 3);
      yield* expectSubmissions(3);
    });
  });

  it.effect('refuses an addition that would pass the most images a group keeps, and submits none of it', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);
      const { ports } = yield* ApplicationFixture;
      const members = yield* ports.groupMemberships.members(ref);
      const first = yield* Effect.fromOption(Array.head(members));

      yield* Effect.forEach(
        Array.range(2, MAX_GROUP_MEMBERS - 1),
        (index) => {
          return ports.generations.claim(
            replaceFields(Generation, first, {
              requestId: RequestIdSchema.make(`seeded-${index}`),
            }),
          );
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const failure = yield* app
        .addToGroup({
          ...ref,
          additionRequestId: ADDITION,
          count: 2,
        })
        .pipe(Effect.flip);

      const fitting = yield* app.addToGroup({
        ...ref,
        additionRequestId: RequestIdSchema.make('one-more'),
        count: 1,
      });

      assert.strictEqual(failure._tag, 'ValidationError');
      assert.strictEqual(fitting.count, MAX_GROUP_MEMBERS);
      yield* expectSubmissions(2);
    });
  });

  it.effect('reuses the images of an addition instead of paying twice when it is made again with its request ID', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);

      const addition = app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 2,
      });

      yield* addition;

      const again = yield* addition;

      assert.strictEqual(again.count, 3);
      yield* expectSubmissions(3);
    });
  });

  it.effect('adds further images for an addition under a new request ID', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);
      yield* app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 1,
      });

      const group = yield* app.addToGroup({
        ...ref,
        additionRequestId: RequestIdSchema.make('more-again'),
        count: 1,
      });

      assert.strictEqual(group.count, 3);
      yield* expectSubmissions(3);
    });
  });

  it.effect('bounds the paid work of each call and finishes the addition when it is made again', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);

      const addition = app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 5,
      });

      const first = yield* addition;
      const second = yield* addition;

      assert.isTrue(first.submissionRemaining);
      assert.isFalse(second.submissionRemaining);
      assert.strictEqual(second.count, 6);
      yield* expectSubmissions(6);
    });
  });

  it.effect('records the added images as bulk members of the group', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);

      const group = yield* app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 1,
      });

      assert.deepStrictEqual(
        Array.map(group.items, (item) => {
          return item.origin;
        }),
        ['bulk', 'bulk'],
      );
    });
  });

  it.effect('generates added images from the group’s saved composition, not later draft edits', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* startedGroup(1);
      yield* app.update({
        draftId: draft.id,
        resolution: '4k',
      });

      yield* app.addToGroup({
        ...ref,
        additionRequestId: ADDITION,
        count: 1,
      });

      const resolutions = yield* submittedResolutions;
      assert.deepStrictEqual(resolutions, ['2k', '2k']);
    });
  });

  it.effect('rejects a count above the request limit before submitting', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(1);

      const failure = yield* Effect.flip(
        app.addToGroup({
          ...ref,
          additionRequestId: ADDITION,
          count: 51,
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
      yield* expectSubmissions(1);
    });
  });
});
