import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect, Struct } from 'effect';

import { completed, freshVersion, prepared, referenceKeys } from '#tests/helpers/reference-scenarios.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Removes the outfit reference from a draft.
 */
const removeOutfit = (fixture: Studio, draftId: string) => {
  return fixture.tool('compose_remove_reference', {
    draftId,
    referenceKey: 'outfit',
  });
};

/**
 * Prepared outfit draft with shoes attached as a second optional reference.
 */
const withShoes = Effect.gen(function* () {
  const context = yield* prepared;
  yield* context.fixture.attachReference(context.draft.id, {
    fileRole: 'accessory',
    key: 'shoes',
    purpose: 'Use the shoes',
  });

  return context;
});

describe('Removing an optional reference', () => {
  it.effect('detaches only the named optional reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* withShoes;

      const remaining = yield* removeOutfit(fixture, draft.id);

      assert.deepStrictEqual(referenceKeys(remaining), ['shoes']);
    });
  });

  it.effect('returns the updated reference map after removal', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* withShoes;

      const remaining = yield* removeOutfit(fixture, draft.id);

      assert.deepInclude(Array.map(remaining.referenceMap, Struct.pick(['key', 'tag'])), {
        key: 'shoes',
        tag: 'ref_image_2',
      });
    });
  });

  it.effect('requires the prompt and layout to be rebuilt after removal', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      yield* removeOutfit(fixture, draft.id);

      const failure = yield* fixture.toolError('compose_generate', ref);

      assert.strictEqual(failure.message, 'Save the complete revised composition prompt before generating this fresh version');
    });
  });

  it.effect('preserves optional references in older version snapshots', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      yield* removeOutfit(context.fixture, context.draft.id);

      const version = yield* freshVersion(context);

      const reference = yield* firstOf(version.references);
      assert.strictEqual(reference.key, 'outfit');
    });
  });

  it.effect('does not allow another user to remove a reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const failure = yield* fixture.toolError(
        'compose_remove_reference',
        {
          draftId: draft.id,
          referenceKey: 'outfit',
        },
        'bob',
      );

      assert.strictEqual(failure.message, 'Composition not found');
    });
  });

  it.effect('rejects removing a scene as an optional reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const failure = yield* fixture.toolError('compose_remove_reference', {
        draftId: draft.id,
        referenceKey: 'scene',
      });

      assert.include(failure.message, 'Use a short lowercase reference key, such as outfit or shoes');
    });
  });
});
