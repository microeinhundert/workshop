import { assert, layer } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { answerNext } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, memberRef, prepared, startedGroup } from '#tests/helpers/application-scenarios.ts';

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
 * The group card the library lists, read from the group's saved summary without touching its members.
 */
const listedGroup = Effect.fnUntraced(function* (app: Studio) {
  const { generations } = yield* app.listGenerations({});

  return yield* firstOf(generations);
});

/**
 * Prepares a draft whose group of two is requested.
 */
const requestingTwo = Effect.gen(function* () {
  const { app, draft } = yield* prepared;
  const fixture = yield* ApplicationFixture;
  const ref = generationRef(draft.id, 'group-request');

  return {
    app,
    ports: fixture.ports,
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

      const card = yield* listedGroup(app);
      assert.deepInclude(card, {
        count: 1,
      });
    });
  });

  it.effect('still reports the emptied group when deleting its last member is retried', () => {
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

      assert.deepStrictEqual(retried.emptiedGroup, generationRef(ref.draftId, ref.requestId));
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

      const card = yield* listedGroup(app);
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

      const card = yield* listedGroup(app);
      assert.deepNestedInclude(card, {
        'counts.deleted': 1,
      });
    });
  });

  it.effect('counts the original when a repeat cannot be claimed after its group started', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const { ports } = yield* ApplicationFixture;
      answerNext(ports.generations.claims, unavailable);

      yield* Effect.flip(
        app.repeat({
          ...ref,
          repeatRequestId: RequestIdSchema.make('repeat-1'),
        }),
      );

      const card = yield* listedGroup(app);
      assert.deepInclude(card, {
        count: 1,
      });
    });
  });
});
