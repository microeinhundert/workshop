import { describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { completed, freshVersion, prepared, referenceKeys } from '#tests/helpers/reference-scenarios.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Removes the outfit reference from a draft.
 */
const removeOutfit = (fixture: Studio, draftId: string) => {
  return fixture.tool('compose_remove_reference', { draft_id: draftId, reference_key: 'outfit' });
};

describe('Removing an optional reference', () => {
  it.effect('detaches only the named optional reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use the shoes' });
      const remaining = yield* removeOutfit(fixture, draft.id);
      expect(referenceKeys(remaining)).toStrictEqual(['shoes']);
    });
  });

  it.effect('returns the updated reference map after removal', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use the shoes' });
      expect((yield* removeOutfit(fixture, draft.id)).reference_map).toContainEqual(expect.objectContaining({ key: 'shoes', tag: 'ref_image_2' }));
    });
  });

  it.effect('requires the prompt and layout to be rebuilt after removal', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      yield* removeOutfit(fixture, draft.id);
      expect((yield* fixture.toolError('compose_generate', ref)).message).toBe('Save the complete revised composition prompt before generating this fresh version');
    });
  });

  it.effect('preserves optional references in older version snapshots', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      yield* removeOutfit(context.fixture, context.draft.id);
      const version = yield* freshVersion(context);
      const reference = yield* Effect.fromOption(Array.head(version.references));
      expect(reference.key).toBe('outfit');
    });
  });

  it.effect('does not allow another user to remove a reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      expect((yield* fixture.toolError('compose_remove_reference', { draft_id: draft.id, reference_key: 'outfit' }, 'bob')).message).toBe('Composition not found');
    });
  });

  it.effect('rejects removing a scene as an optional reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      expect((yield* fixture.toolError('compose_remove_reference', { draft_id: draft.id, reference_key: 'scene' })).message).toBe('Use a short lowercase reference key, such as outfit or shoes');
    });
  });
});
