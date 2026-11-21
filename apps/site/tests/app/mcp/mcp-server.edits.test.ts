import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { forgetCalls } from '@studio/test-kit/scripted-operation.ts';
import type { WireArguments } from '@studio/test-kit/wire.ts';
import { Array, Effect, MutableRef, Predicate } from 'effect';

import { decodeRef, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { removeStored, storedEncoded } from '#tests/helpers/bucket.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { draftRecord, resultKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Failure message of a generation whose prompt was not revised for the fresh version.
 */
const REVISE_PROMPT = 'Save the complete revised composition prompt before generating this fresh version';

/**
 * Tool arguments that start a follow-up edit of a generation.
 */
const editArguments = (ref: WireRef, instruction = 'Extend the hair to the knees') => {
  return {
    ...ref,
    instruction,
  };
};

/**
 * Completes a generation and starts a follow-up draft from it.
 */
const editedCompletion = Effect.gen(function* () {
  const { draft, fixture, ref } = yield* completedGeneration;
  const child = yield* fixture.tool('compose_edit', editArguments(ref));

  return {
    child,
    draft,
    fixture,
    ref,
  };
});

/**
 * Revises a follow-up draft and submits it as a fresh version.
 */
const generateVersion = Effect.fn('generateVersion')(function* (fixture: Studio, childRef: WireRef, update: WireArguments) {
  yield* fixture.tool('compose_update', {
    draftId: childRef.draftId,
    ...update,
  });
  yield* fixture.tool('compose_generate', childRef);

  return childRef;
});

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

      const fresh = yield* storedEncoded(fixture.bucket, draftRecord(draft.id));
      const edited = yield* storedEncoded(fixture.bucket, draftRecord(child.id));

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

      assert.deepInclude(images, fixture.images.scene);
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

      assert.deepInclude(images, fixture.images.person);
    });
  });

  it.effect('requires a revised prompt before generating a fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      const failure = yield* fixture.toolError('compose_generate', {
        draftId: child.id,
        requestId: 'edit-1',
      });

      assert.strictEqual(failure.message, REVISE_PROMPT);
    });
  });

  it.effect.each<{
    readonly index: number;
    readonly label: string;
    readonly role: keyof Studio['images'];
  }>([
    {
      index: 0,
      label: 'scene',
      role: 'scene',
    },
    {
      index: 1,
      label: 'identity',
      role: 'person',
    },
  ])('sends the original $label to BFL for a fresh version', ({ index, role }) => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'edit-1',
        },
        {
          boxes: layout(),
          prompt: CAPTION,
        },
      );

      const sent = yield* submission(fixture, 'last');
      assertSome(Array.get(sent.images, index), fixture.images[role]);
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

  it.effect('sends the complete revised prompt for the fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      const revised = `${CAPTION} Her straight hair reaches her knees.`;

      yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'fresh-1',
        },
        {
          prompt: revised,
        },
      );

      const sent = yield* submission(fixture, 'last');
      assert.include(sent.prompt, revised);
    });
  });

  it.effect('keeps original references across repeated prompt revisions', () => {
    return Effect.gen(function* () {
      const { child, draft, fixture } = yield* editedCompletion;

      const childRef = yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'fresh-1',
        },
        {
          prompt: `${CAPTION} Her hair reaches her knees.`,
        },
      );

      yield* fixture.tool('compose_poll', childRef);

      const grandchild = yield* fixture.tool('compose_edit', editArguments(childRef));

      assert.deepStrictEqual(grandchild.scene, draft.scene);
    });
  });

  it.effect('does not submit a paid job before the revised prompt is saved', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      yield* fixture.call('compose_generate', {
        draftId: child.id,
        requestId: 'blocked',
      });

      const submissions = yield* fixture.submissions;
      assert.lengthOf(submissions, 1);
    });
  });

  it.effect('retains creative choices from the selected generation snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;

      const choices = {
        clothing: 'linen',
        mode: 'replace',
        pose: 'seated',
      };

      yield* fixture.tool('compose_update', {
        choices,
        draftId: draft.id,
      });
      yield* fixture.tool('compose_generate', ref);
      MutableRef.set(fixture.state.ready, true);
      yield* fixture.tool('compose_poll', ref);
      yield* fixture.tool('compose_update', {
        choices: {
          pose: 'standing',
        },
        draftId: draft.id,
      });

      const child = yield* fixture.tool('compose_edit', editArguments(ref));

      assert.deepStrictEqual(child.choices, choices);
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

      const entry = yield* Effect.fromOption(Array.head(history.generations));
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
