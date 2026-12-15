import { assert, layer } from '@effect/vitest';
import { answerNext } from '@microeinhundert/test-kit';
import { Effect, Predicate } from 'effect';

import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { isTombstone } from '#tests/helpers/generation-tombstone.ts';
import { beforeFirstWrite } from '#tests/helpers/write-hooks.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('Deleting the last image of a generation group', (it) => {
  it.effect('deletes the group along with its last image and names it in the deletion', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);

      const deletion = yield* app.deleteGeneration(last);

      const isGroupDeleted = yield* isTombstone(ref);
      assert.deepStrictEqual(deletion.emptiedGroup, ref);
      assert.isTrue(isGroupDeleted);
    });
  });

  it.effect('deletes the group of its last image even when the removal of that image fails', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);
      answerNext(applicationFixture.ports.bucket.deletes, () => {
        return Promise.reject(new Error('storage unavailable'));
      });

      const failure = yield* app.deleteGeneration(last).pipe(Effect.flip);

      const listed = yield* app.listGenerations({});
      const isGroupDeleted = yield* isTombstone(ref);
      assert.strictEqual(failure._tag, 'OperationError');
      assert.deepStrictEqual(listed.generations, []);
      assert.isTrue(isGroupDeleted);
    });
  });

  it.effect('names the group when a concurrent request deletes it just before this deletion does', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, group, ref } = yield* startedGroup(2);
      const first = yield* memberRef(group, 0);
      const last = yield* memberRef(group, 1);
      yield* app.deleteGeneration(first);

      const concurrentDeletion = yield* detached((studio) => {
        return studio.deleteGroup(ref);
      });

      beforeFirstWrite(
        {
          operation: applicationFixture.ports.generations.saves,
          write: applicationFixture.ports.generations.repository.save,
        },
        (record) => {
          return record.requestId === ref.requestId && record.isDeleted;
        },
        concurrentDeletion,
      );

      const deletion = yield* app.deleteGeneration(last);

      assert.deepStrictEqual(deletion.emptiedGroup, ref);
    });
  });

  it.effect('names no group when the deleted image leaves others in it', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);

      const deletion = yield* app.deleteGeneration(member);

      assert.isFalse(Predicate.hasProperty(deletion, 'emptiedGroup'));
    });
  });
});
