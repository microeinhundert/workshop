import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { memberRef, onlyListedGroup, prepared, startedGroup } from '#tests/helpers/application-scenarios.ts';

/**
 * A storage failure a test injects.
 */
const unavailable = () => {
  return Effect.fail(
    OperationError.make({
      message: 'Storage unavailable',
    }),
  );
};

/**
 * Prepares a draft whose group of two is requested.
 */
const requestingTwo = Effect.gen(function* () {
  const { app, draft } = yield* prepared;
  const applicationFixture = yield* ApplicationFixture;
  const ref = generationRef(draft.id, 'group-request');

  return {
    app,
    ports: applicationFixture.ports,
    ref,
    request: app.submitGroup({
      ...ref,
      count: 2,
    }),
  };
});

layer(applicationLayer, {
  buildPerTest: true,
})('The saved summary of a group', (it) => {
  it.effect('counts the members that joined before a later member failed', () => {
    return Effect.gen(function* () {
      const { app, ports, request } = yield* requestingTwo;
      answerNext(ports.generations.claims, ports.generations.repository.claim);
      answerNext(ports.generations.claims, ports.generations.repository.claim);
      answerNext(ports.generations.claims, unavailable);

      yield* Effect.flip(request);

      const card = yield* onlyListedGroup(app);
      assert.deepInclude(card, {
        count: 1,
      });
    });
  });

  it.effect('names the emptied group in the retry of a deletion whose removal failed after it deleted the group', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const { ports } = yield* ApplicationFixture;
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);
      answerNext(ports.bucket.deletes, () => {
        return Promise.reject(new TypeError('Storage unavailable'));
      });
      yield* Effect.flip(app.deleteGeneration(last));

      const retried = yield* app.deleteGeneration(last);

      assert.deepStrictEqual(retried.emptiedGroup, ref);
    });
  });

  it.effect('names the emptied group when another request deleted the group meanwhile', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);
      yield* app.deleteGroup(ref);

      const deletion = yield* app.deleteGeneration(last);

      assert.deepStrictEqual(deletion.emptiedGroup, ref);
    });
  });

  it.effect('is repaired by the next poll when it could not be saved', () => {
    return Effect.gen(function* () {
      const { app, ports, ref, request } = yield* requestingTwo;
      answerNext(ports.generations.saves, ports.generations.repository.save);
      answerNext(ports.generations.saves, ports.generations.repository.save);
      answerNext(ports.generations.saves, unavailable);
      yield* Effect.flip(request);

      yield* app.pollGroup({
        ...ref,
        pollCursor: 0,
      });

      const card = yield* onlyListedGroup(app);
      assert.deepInclude(card, {
        count: 2,
      });
    });
  });

  it.effect('counts a deleted member whose stored result could not be removed', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const { ports } = yield* ApplicationFixture;
      const member = yield* memberRef(group, 0);
      answerNext(ports.bucket.deletes, () => {
        return Promise.reject(new TypeError('Storage unavailable'));
      });

      yield* Effect.flip(app.deleteGeneration(member));

      const card = yield* onlyListedGroup(app);
      assert.deepNestedInclude(card, {
        'counts.deleted': 1,
      });
    });
  });
});
