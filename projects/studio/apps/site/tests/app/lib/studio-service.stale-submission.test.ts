import { assert, layer } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';

/**
 * Makes the next save of a generation record fail, so BFL's answer to a submission is never saved.
 */
const failNextSave = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;
  answerNext(ports.generations.saves, () => {
    return Effect.fail(
      OperationError.make({
        message: 'Storage unavailable',
      }),
    );
  });
});

/**
 * A generation left `Submitting`: BFL was asked, but saving its answer failed.
 */
const leftSubmitting = Effect.gen(function* () {
  const setup = yield* prepared;
  yield* failNextSave;
  yield* Effect.flip(setup.app.generate(setup.ref));

  return setup;
});

/**
 * A group of one whose member was left `Submitting`: BFL was asked, but saving its answer failed.
 */
const groupLeftSubmitting = Effect.gen(function* () {
  const { app, draft } = yield* prepared;
  const ref = generationRef(draft.id, 'group-request');
  yield* failNextSave;

  yield* Effect.flip(
    app.submitGroup({
      ...ref,
      count: 1,
    }),
  );

  return {
    app,
    ref,
  };
});

layer(applicationLayer, {
  buildPerTest: true,
})('A submission whose outcome was never saved', (it) => {
  it.effect('reads as still in progress while it is recent', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* leftSubmitting;

      const state = yield* app.poll(ref);

      assert.strictEqual(state.status, 'Submitting');
    });
  });

  it.effect('reads as uncertain to a poll once it is a minute old', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* leftSubmitting;
      yield* TestClock.adjust(Duration.minutes(1));

      const state = yield* app.poll(ref);

      assert.strictEqual(state.status, 'Unknown');
    });
  });

  it.effect('lists as uncertain once it is a minute old, though nobody polled it', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* leftSubmitting;
      yield* TestClock.adjust(Duration.minutes(1));

      const { generations } = yield* app.listGenerations({});

      const history = yield* app.history({
        draftId: draft.id,
      });

      const card = yield* firstOf(generations);
      const entry = yield* firstOf(history.generations);
      assert.strictEqual(card.status, 'Unknown');
      assert.strictEqual(entry.status, 'Unknown');
    });
  });

  it.effect('leaves its group needing attention once it is a minute old, though nobody polled it', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* groupLeftSubmitting;
      yield* TestClock.adjust(Duration.minutes(1));

      const { generations } = yield* app.listGroups({});
      const group = yield* app.groupStatus(ref);

      const card = yield* firstOf(generations);
      const member = yield* firstOf(group.items);
      assert.strictEqual(card.status, 'Needs attention');
      assert.strictEqual(group.status, 'Needs attention');
      assert.strictEqual(member.status, 'Unknown');
    });
  });
});
