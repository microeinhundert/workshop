import { assert, layer } from '@effect/vitest';
import { answerAlways, forgetCalls, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function, HashSet } from 'effect';

import { BflError, BflRequestFailed } from '#src/shared/model/bfl-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { concurrently } from '#tests/helpers/concurrent-requests.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the group a draft starts.
 */
const GROUP_REQUEST = 'group-request';

/**
 * Request IDs of every member of a group, in group order.
 */
const memberIds = (group: {
  readonly items: readonly {
    readonly requestId: string;
  }[];
}) => {
  return Array.map(group.items, (item) => {
    return item.requestId;
  });
};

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
})('Generation group submission', (it) => {
  it.effect('creates exactly the requested number of distinct members once every call is made', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(7);
      yield* app.submitGroup({
        ...ref,
        count: 7,
      });

      const group = yield* app.submitGroup({
        ...ref,
        count: 7,
      });

      const distinct = HashSet.fromIterable(memberIds(group));
      assert.strictEqual(HashSet.size(distinct), 7);
      assert.isFalse(group.submissionRemaining);
    });
  });

  it.effect('reports images left to submit while the request is not complete', () => {
    return Effect.gen(function* () {
      const { group } = yield* startedGroup(4);

      assert.lengthOf(group.items, 3);
      assert.isTrue(group.submissionRemaining);
    });
  });

  it.effect('records every image of a group request as a bulk member of the group', () => {
    return Effect.gen(function* () {
      const { group } = yield* startedGroup(2);

      assert.deepStrictEqual(
        Array.map(group.items, (item) => {
          return item.origin;
        }),
        ['bulk', 'bulk'],
      );
    });
  });

  it.effect('bounds paid submission work per call', () => {
    return Effect.gen(function* () {
      yield* startedGroup(7);

      yield* expectSubmissions(3);
    });
  });

  it.effect('submits only the remaining members when the same group is requested again', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);

      yield* app.submitGroup({
        ...ref,
        count: 4,
      });

      yield* expectSubmissions(4);
    });
  });

  it.effect('does not submit again once every member exists', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(2);

      yield* app.submitGroup({
        ...ref,
        count: 2,
      });

      yield* expectSubmissions(2);
    });
  });

  it.effect('keeps member IDs stable when a submission is repeated', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);

      const repeated = yield* app.submitGroup({
        ...ref,
        count: 2,
      });

      assert.deepStrictEqual(memberIds(repeated), memberIds(group));
    });
  });

  it.effect('rejects an individual submission under the prefix reserved for the images of a group request', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* startedGroup(4);

      const failure = yield* Effect.flip(app.generate(generationRef(draft.id, 'grp_member')));

      assert.strictEqual(failure._tag, 'ValidationError');
      yield* expectSubmissions(3);
    });
  });

  it.effect('rejects treating a group ID as an individual generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);

      const failure = yield* Effect.flip(app.generate(ref));

      assert.strictEqual(failure._tag, 'ValidationError');
      yield* expectSubmissions(3);
    });
  });

  it.effect('submits only the further images a larger count asks for under the same request ID', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(2);

      yield* app.submitGroup({
        ...ref,
        count: 3,
      });

      yield* expectSubmissions(3);
    });
  });

  it.effect('rejects a count above the group limit before submitting', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;

      const failure = yield* Effect.flip(
        app.submitGroup({
          ...generationRef(draft.id, GROUP_REQUEST),
          count: 51,
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
      yield* expectSubmissions(0);
    });
  });

  it.effect('submits later members with the resolution the group started with', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* startedGroup(4);
      yield* app.update({
        draftId: draft.id,
        resolution: '4k',
      });

      yield* app.submitGroup({
        ...ref,
        count: 4,
      });

      const resolutions = yield* submittedResolutions;
      assert.deepStrictEqual(resolutions, ['2k', '2k', '2k', '2k']);
    });
  });

  it.effect('leaves later draft edits in place when a group resumes', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* startedGroup(4);
      yield* app.update({
        draftId: draft.id,
        resolution: '4k',
      });

      yield* app.submitGroup({
        ...ref,
        count: 4,
      });

      const stored = yield* app.read({
        draftId: draft.id,
      });

      assert.strictEqual(stored.resolution, '4k');
    });
  });

  it.effect('submits each member once when the same group is requested concurrently', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;

      const submit = app.submitGroup({
        ...generationRef(draft.id, GROUP_REQUEST),
        count: 3,
      });

      yield* concurrently([submit, submit]);

      yield* expectSubmissions(3);
    });
  });

  it.effect('does not resubmit a member whose submission outcome is uncertain', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(4);
      answerAlways(
        applicationFixture.generator.submit,
        Function.constant(
          Effect.fail(
            BflError.make({
              message: 'Lost submission response',
              reason: BflRequestFailed.make(),
            }),
          ),
        ),
      );
      yield* app.submitGroup({
        ...ref,
        count: 4,
      });
      forgetCalls(applicationFixture.generator.submit);

      yield* app.submitGroup({
        ...ref,
        count: 4,
      });

      yield* expectSubmissions(0);
    });
  });
});
