import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef } from 'effect';

import { preparedSurprise, SURPRISE_CAPTION } from '#tests/helpers/surprise-scenario.ts';

describe('Surprise me execution', () => {
  it.effect('saves the selected mode and complete delegated plan in one update without charging', () => {
    return Effect.gen(function* () {
      const { fixture, saved } = yield* preparedSurprise;
      const submissions = yield* fixture.submissions;

      assert.strictEqual(saved.nextStage, 'reviewAndGenerate');
      assert.strictEqual(saved.awaiting, 'assistant');
      assert.strictEqual(saved.answers.generationMode?.id, 'surprise_me');
      assert.strictEqual(saved.prompt, SURPRISE_CAPTION);
      assert.strictEqual(saved.revisionPending, false);
      assert.lengthOf(saved.boxes, 1);
      assert.isEmpty(submissions);
    });
  });

  it.effect('retains the saved mode and final stage after reads and reference attachment', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;
      yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });
      yield* fixture.attachReference(ref.draftId);

      const read = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      assert.strictEqual(read.answers.generationMode?.id, 'surprise_me');
      assert.strictEqual(read.nextStage, 'reviewAndGenerate');
      assert.strictEqual(read.revisionPending, true);
    });
  });

  it.effect('waits for the result of its submitted request instead of the assistant', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;
      yield* fixture.tool('compose_generate', ref);

      const submitted = yield* fixture.tool('compose_draft_state', {
        draftId: ref.draftId,
      });

      assert.strictEqual(submitted.lastJob, ref.requestId);
      assert.strictEqual(submitted.awaiting, 'result');
    });
  });

  it.effect('refuses a second request from its submitted draft and pays for one image', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;
      yield* fixture.tool('compose_generate', ref);

      const failure = yield* fixture.toolError('compose_generate', {
        draftId: ref.draftId,
        requestId: 'another-request',
      });

      const unclaimed = yield* fixture.toolError('compose_poll', {
        draftId: ref.draftId,
        requestId: 'another-request',
      });

      const submissions = yield* fixture.submissions;

      assert.include(failure.message, `already submitted request ${ref.requestId}`);
      assert.include(unclaimed.message, 'not found');
      assert.lengthOf(submissions, 1);
    });
  });

  it.effect('submits a new request from a draft whose generation was deleted', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;
      yield* fixture.tool('compose_generate', ref);
      MutableRef.set(fixture.state.ready, true);
      yield* fixture.tool('compose_poll', ref);
      yield* fixture.tool('compose_delete_generation', ref);

      const next = {
        draftId: ref.draftId,
        requestId: 'after-deletion',
      };

      yield* fixture.tool('compose_generate', next);

      const draft = yield* fixture.tool('compose_draft_state', {
        draftId: ref.draftId,
      });

      const submissions = yield* fixture.submissions;

      assert.strictEqual(draft.lastJob, next.requestId);
      assert.lengthOf(submissions, 2);
    });
  });

  it.effect('submits the verified plan once and inspects its completed result under the same request', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;

      const read = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      assert.strictEqual(read.nextStage, 'reviewAndGenerate');
      yield* fixture.tool('compose_generate', ref);
      yield* fixture.tool('compose_generate', ref);
      MutableRef.set(fixture.state.ready, true);
      const ready = yield* fixture.tool('compose_poll', ref);
      const preview = yield* fixture.tool('compose_inspect_image', ref);
      const submissions = yield* fixture.submissions;

      assert.strictEqual(ready.status, 'Ready');
      assert.strictEqual(preview.requestId, ref.requestId);
      assert.isAbove(preview.image.data.length, 0);
      assert.lengthOf(submissions, 1);
    });
  });
});
