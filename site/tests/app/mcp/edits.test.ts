import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Option, Predicate } from 'effect';
import { expect } from 'vite-plus/test';

import { decodeRef, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { removeStored, storedEncoded } from '#tests/helpers/bucket.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { draftRecord, resultKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import type { WireArguments } from '#tests/helpers/wire.ts';

/**
 * Tool arguments that start a follow-up edit of a generation.
 */
const editArguments = (ref: WireRef, instruction = 'Extend the hair to the knees') => {
  return { draft_id: ref.draft_id, instruction, source_request_id: ref.request_id };
};

/**
 * Completes a generation and starts a follow-up draft from it.
 */
const editedCompletion = Effect.gen(function* () {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.completed;
  const child = yield* fixture.tool('compose_edit', editArguments(ref));

  return { child, draft, fixture, ref };
});

/**
 * Revises a follow-up draft and submits it as a fresh version.
 */
const generateVersion = Effect.fn('generateVersion')(function* (fixture: Studio, childRef: WireRef, update: WireArguments) {
  yield* fixture.tool('compose_update', { draft_id: childRef.draft_id, ...update });
  yield* fixture.tool('compose_generate', childRef);

  return childRef;
});

describe('Follow-up editing', () => {
  it.effect('rejects edits of an unfinished generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.toolError('compose_edit', editArguments(ref))).message).toBe('Select a completed generation from this draft');
    });
  });

  it.effect('stores the child draft’s parent under its wire ids and no parent on a fresh draft', () => {
    return Effect.gen(function* () {
      const { child, draft, fixture, ref } = yield* editedCompletion;
      const fresh = yield* storedEncoded(fixture.bucket, draftRecord(draft.id));
      const edited = yield* storedEncoded(fixture.bucket, draftRecord(child.id));
      expect([Predicate.hasProperty(fresh, 'parent'), edited.parent]).toStrictEqual([false, ref]);
    });
  });

  it.effect('records both source IDs in the child draft’s parent', () => {
    return Effect.gen(function* () {
      const { child, ref } = yield* editedCompletion;
      const source = yield* decodeRef(ref);
      expect(child.parent).toStrictEqual(Option.some(source));
    });
  });

  it.effect('uses the original uploaded scene in the child draft', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      const images = yield* fixture.readImages(child.id);
      expect(images).toContainEqual(fixture.images.scene);
    });
  });

  it.effect('uses the generation’s identity snapshot after the original draft changes', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.completed;
      yield* fixture.attach(draft.id, 'person');
      expect((yield* fixture.tool('compose_edit', editArguments(ref))).person).toStrictEqual(draft.person);
    });
  });

  it.effect('retains the identity image’s bytes in the child draft', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      const images = yield* fixture.readImages(child.id);
      expect(images).toContainEqual(fixture.images.person);
    });
  });

  it.effect('requires a revised prompt before generating a fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      expect((yield* fixture.toolError('compose_generate', { draft_id: child.id, request_id: 'edit-1' })).message).toBe('Save the complete revised composition prompt before generating this fresh version');
    });
  });

  it.effect.each<readonly [string, keyof Studio['images'], number]>([
    ['scene', 'scene', 0],
    ['identity', 'person', 1],
  ])('sends the original %s to BFL for a fresh version', ([, role, index]) => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      yield* generateVersion(fixture, { draft_id: child.id, request_id: 'edit-1' }, { boxes: layout(), prompt: CAPTION });
      expect((yield* submission(fixture, 'last')).images[index]).toStrictEqual(fixture.images[role]);
    });
  });

  it.effect('starts from the selected version’s saved prompt after draft changes', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.completed;
      yield* fixture.tool('compose_update', { draft_id: draft.id, prompt: 'An unrelated later prompt with different clothing and pose.' });
      expect((yield* fixture.tool('compose_edit', editArguments(ref))).prompt).toBe(CAPTION);
    });
  });

  it.effect('retains the original scene snapshot after draft changes', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.completed;
      yield* fixture.attach(draft.id, 'scene');
      expect((yield* fixture.tool('compose_edit', editArguments(ref))).scene).toStrictEqual(draft.scene);
    });
  });

  it.effect('sends the complete revised prompt for the fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      const revised = `${CAPTION} Her straight hair reaches her knees.`;
      yield* generateVersion(fixture, { draft_id: child.id, request_id: 'fresh-1' }, { prompt: revised });
      expect((yield* submission(fixture, 'last')).prompt).toContain(revised);
    });
  });

  it.effect('keeps original references across repeated prompt revisions', () => {
    return Effect.gen(function* () {
      const { child, draft, fixture } = yield* editedCompletion;
      const childRef = yield* generateVersion(fixture, { draft_id: child.id, request_id: 'fresh-1' }, { prompt: `${CAPTION} Her hair reaches her knees.` });
      yield* fixture.tool('compose_poll', childRef);
      expect((yield* fixture.tool('compose_edit', editArguments(childRef))).scene).toStrictEqual(draft.scene);
    });
  });

  it.effect('does not submit a paid job before the revised prompt is saved', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      yield* fixture.call('compose_generate', { draft_id: child.id, request_id: 'blocked' });
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('retains creative choices from the selected generation snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      const choices = { clothing: 'linen', mode: 'replace', pose: 'seated' };
      yield* fixture.tool('compose_update', { choices, draft_id: draft.id });
      yield* fixture.tool('compose_generate', ref);
      MutableRef.set(fixture.state.ready, true);
      yield* fixture.tool('compose_poll', ref);
      yield* fixture.tool('compose_update', { choices: { pose: 'standing' }, draft_id: draft.id });
      expect((yield* fixture.tool('compose_edit', editArguments(ref))).choices).toStrictEqual(choices);
    });
  });

  it.effect('prepares a prompt revision without fetching result pixels', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* removeStored(fixture.bucket, resultKey(ref));
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_edit', editArguments(ref));
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('creates independent branches from the same generation', () => {
    return Effect.gen(function* () {
      const { child, fixture, ref } = yield* editedCompletion;
      expect((yield* fixture.tool('compose_edit', editArguments(ref, 'Use a linen coat'))).id).not.toBe(child.id);
    });
  });

  it.effect('keeps the source generation in its original draft’s history', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* editedCompletion;
      const history = yield* fixture.tool('compose_history', { draft_id: ref.draft_id });
      const entry = yield* Effect.fromOption(Array.head(history.generations));
      expect(entry.request_id).toBe(ref.request_id);
    });
  });

  it.effect('preserves the parent draft when an edit is created', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const before = yield* fixture.tool('compose_read', { draft_id: ref.draft_id });
      yield* fixture.tool('compose_edit', editArguments(ref));
      const after = yield* fixture.tool('compose_read', { draft_id: ref.draft_id });
      expect(after).toStrictEqual(before);
    });
  });

  it.effect('rejects edits from another user’s draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect((yield* fixture.toolError('compose_edit', editArguments(ref), 'bob')).message).toBe('Composition not found');
    });
  });
});
