import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, MutableRef, Predicate } from 'effect';

import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { decodeRef } from '#tests/helpers/addresses.ts';
import { removeStored } from '#tests/helpers/bucket.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { editArguments, editedCompletion } from '#tests/helpers/follow-up-edits.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import { resultKey } from '#tests/helpers/storage-keys.ts';
import { storedDraftEncoded } from '#tests/helpers/stored-records.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Follow-up editing', () => {
  it.effect('rejects edits of an unfinished generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;

      const failure = yield* fixture.toolError('compose_edit', editArguments(ref));

      assert.strictEqual(failure.message, 'Select a completed generation from this draft');
    });
  });

  it.effect('stores the child draft’s parent as its generation reference and no parent on a fresh draft', () => {
    return Effect.gen(function* () {
      const { child, draft, fixture, ref } = yield* editedCompletion;

      const fresh = yield* storedDraftEncoded(fixture, draft.id);
      const edited = yield* storedDraftEncoded(fixture, child.id);

      assert.deepStrictEqual([Predicate.hasProperty(fresh, 'parent'), edited.parent], [false, ref]);
    });
  });

  it.effect('records both source IDs in the child draft’s parent', () => {
    return Effect.gen(function* () {
      const { child, ref } = yield* editedCompletion;

      const source = yield* decodeRef(ref);

      assertSome(child.parent, source);
    });
  });

  it.effect('uses the original uploaded scene in the child draft', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      const images = yield* fixture.readImages(child.id);

      const scene = yield* storedFormOf(fixture.images.scene);

      assert.deepInclude(images, scene);
    });
  });

  it.effect('uses the generation’s identity snapshot after the original draft changes', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* completedGeneration;
      yield* fixture.attach(draft.id, 'person');

      const child = yield* fixture.tool('compose_edit', editArguments(ref));

      assert.deepStrictEqual(child.person, draft.person);
    });
  });

  it.effect('retains the identity image’s bytes in the child draft', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      const images = yield* fixture.readImages(child.id);

      const person = yield* storedFormOf(fixture.images.person);

      assert.deepInclude(images, person);
    });
  });

  it.effect('starts from the selected version’s saved prompt after draft changes', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* completedGeneration;
      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        prompt: 'An unrelated later prompt with different clothing and pose.',
      });

      const child = yield* fixture.tool('compose_edit', editArguments(ref));

      assert.strictEqual(child.prompt, CAPTION);
    });
  });

  it.effect('retains the original scene snapshot after draft changes', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* completedGeneration;
      yield* fixture.attach(draft.id, 'scene');

      const child = yield* fixture.tool('compose_edit', editArguments(ref));

      assert.deepStrictEqual(child.scene, draft.scene);
    });
  });

  it.effect('retains confirmed answers from the selected generation snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;

      const answers: StageAnswers = {
        generationMode: {
          id: 'walk_through',
          label: 'Walk through',
        },
        operation: {
          id: 'replace',
          label: 'Replace',
        },
        target: {
          id: 'seated_woman',
          label: 'Seated woman',
        },
      };

      yield* fixture.tool('compose_update', {
        answers,
        draftId: draft.id,
      });
      yield* fixture.tool('compose_generate', ref);
      MutableRef.set(fixture.state.ready, true);
      yield* fixture.tool('compose_poll', ref);
      yield* fixture.tool('compose_update', {
        answers: {
          operation: {
            id: 'add',
            label: 'Add',
          },
        },
        draftId: draft.id,
      });

      const child = yield* fixture.tool('compose_edit', editArguments(ref));

      assert.deepStrictEqual(child.answers, answers);
    });
  });

  it.effect('prepares a prompt revision without fetching result pixels', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;
      yield* removeStored(fixture.bucket, resultKey(ref));
      forgetCalls(fixture.fetch);

      yield* fixture.tool('compose_edit', editArguments(ref));

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('refuses an edit request that states a purpose', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const failure = yield* fixture.toolError('compose_edit', {
        ...editArguments(ref),
        purpose: 'user_edit',
      });

      assert.match(failure.message, /^Invalid parameters for tool 'compose_edit'/u);
    });
  });

  it.effect('creates independent branches from the same generation', () => {
    return Effect.gen(function* () {
      const { child, fixture, ref } = yield* editedCompletion;

      const branch = yield* fixture.tool('compose_edit', editArguments(ref, 'Use a linen coat'));

      assert.notStrictEqual(branch.id, child.id);
    });
  });

  it.effect('keeps the source generation in its original draft’s history', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* editedCompletion;

      const history = yield* fixture.tool('compose_history', {
        draftId: ref.draftId,
      });

      const entry = yield* firstOf(history.generations);
      assert.strictEqual(entry.requestId, ref.requestId);
    });
  });

  it.effect('preserves the parent draft when an edit is created', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const before = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      yield* fixture.tool('compose_edit', editArguments(ref));

      const after = yield* fixture.tool('compose_read', {
        draftId: ref.draftId,
      });

      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('rejects edits from another user’s draft', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const failure = yield* fixture.toolError('compose_edit', editArguments(ref), 'bob');

      assert.strictEqual(failure.message, 'Composition not found');
    });
  });
});
