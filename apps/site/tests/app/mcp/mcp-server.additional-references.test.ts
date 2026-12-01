import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { forgetCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import type { WireArguments } from '@studio/test-kit/shared/lib/wire.ts';
import { Array, Effect, Tuple } from 'effect';
import { McpSchema } from 'effect/ai';

import { storedBytes } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { prepared, referenceKeys, referencePurposes, upload } from '#tests/helpers/reference-scenarios.ts';
import { imageKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf } from '#tests/helpers/tool-content.ts';

/**
 * Key and purpose the fixture's outfit reference is saved with.
 */
const OUTFIT_PURPOSE = ['outfit', 'Use the clothing cut and fabric'];

/**
 * Failure message of a generation whose prompt does not yet review every reference.
 */
const REVISE_PROMPT = 'Save the complete revised composition prompt before generating this fresh version';

/**
 * Attachment roles the fixture serves the noisy photo for: the scene, the person and every optional reference.
 */
const NOISY_ROLES = Tuple.make('outfit', 'person', 'scene');

/**
 * Draft with both required images and every optional reference slot filled.
 */
const fullDraft = Effect.fn('fullDraft')(function* (fixture: Studio) {
  const draft = yield* fixture.draftWithImages;

  yield* Effect.forEach(
    Array.range(0, 7),
    (index) => {
      return fixture.attachReference(draft.id, {
        key: `item_${index}`,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return draft;
});

/**
 * Draft with both required images and the outfit attached as its first optional reference.
 */
const outfitAttached = Effect.gen(function* () {
  const fixture = yield* studio();
  const draft = yield* fixture.draftWithImages;
  const saved = yield* fixture.attachReference(draft.id);
  const outfit = yield* firstOf(saved.references);

  return {
    draft,
    fixture,
    outfit,
    saved,
  };
});

describe('Optional reference image attachments', () => {
  it.effect('saves an outfit image with its key and purpose', () => {
    return Effect.gen(function* () {
      const { saved } = yield* outfitAttached;

      assert.deepStrictEqual(referencePurposes(saved), [OUTFIT_PURPOSE]);
    });
  });

  it.effect('stores the actual outfit bytes', () => {
    return Effect.gen(function* () {
      const { fixture, outfit } = yield* outfitAttached;

      const stored = yield* storedFormOf(fixture.images.outfit);

      assertSome(storedBytes(fixture.bucket, imageKey(outfit.id)), stored);
    });
  });

  it.effect('keeps the scene and person slots while attaching an outfit', () => {
    return Effect.gen(function* () {
      const { draft, saved } = yield* outfitAttached;

      assert.deepStrictEqual([saved.scene, saved.person], [draft.scene, draft.person]);
    });
  });

  it.effect('maps the first optional image to image 3', () => {
    return Effect.gen(function* () {
      const { outfit, saved } = yield* outfitAttached;

      assertSome(Array.last(saved.referenceMap), {
        id: outfit.id,
        imageNumber: 3,
        key: 'outfit',
        purpose: 'Use the clothing cut and fabric',
        role: 'ref_image_2',
        tag: 'ref_image_2',
      });
    });
  });

  it.effect('returns optional image bytes when reading the draft', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const images = yield* fixture.readImages(draft.id);

      const outfit = yield* storedFormOf(fixture.images.outfit);

      assert.deepInclude(images, outfit);
    });
  });

  it.effect('includes optional images in native MCP image content', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const result = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      assert.lengthOf(blocksOf(result, McpSchema.ImageContent), 3);
    });
  });

  it.effect('replaces a named reference in its existing slot', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      yield* fixture.attachReference(draft.id, {
        fileRole: 'accessory',
        key: 'shoes',
        purpose: 'Use these shoes',
      });

      const replaced = yield* fixture.attachReference(draft.id, {
        fileRole: 'accessory',
        key: 'outfit',
        purpose: 'Use this new coat',
      });

      assert.deepStrictEqual(referenceKeys(replaced), ['outfit', 'shoes']);
    });
  });

  it.effect('preserves the saved caption for prompt revision after an attachment', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;

      const saved = yield* fixture.attachReference(draft.id);

      assert.strictEqual(saved.prompt, CAPTION);
    });
  });

  it.effect('blocks generation until the new reference is reviewed in the prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      yield* fixture.attachReference(draft.id);

      const failure = yield* fixture.toolError('compose_generate', ref);

      assert.strictEqual(failure.message, REVISE_PROMPT);
    });
  });

  it.effect('does not call BFL when a reference is attached', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* outfitAttached;

      assert.lengthOf(fixture.requests('bfl.ai'), 0);
    });
  });

  it.effect.each<{
    readonly changes: WireArguments;
    readonly label: string;
  }>([
    {
      changes: {
        referenceKey: undefined,
      },
      label: 'a missing key',
    },
    {
      changes: {
        referenceKey: '../outfit',
      },
      label: 'an unsafe key',
    },
    {
      changes: {
        purpose: undefined,
      },
      label: 'a missing purpose',
    },
  ])('rejects $label before downloading', ({ changes }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');

      yield* fixture.call('compose_attach_image', upload(draft.id, changes));

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('rejects a ninth optional reference before downloading', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fullDraft(fixture);
      forgetCalls(fixture.fetch);

      yield* fixture.call(
        'compose_attach_image',
        upload(draft.id, {
          referenceKey: 'ninth',
        }),
      );

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('allows replacing an optional image at full capacity', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fullDraft(fixture);

      const saved = yield* fixture.attachReference(draft.id, {
        key: 'item_0',
      });

      assert.lengthOf(saved.references, 8);
    });
  });

  it.effect('rejects another user before downloading an optional image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      forgetCalls(fixture.fetch);

      yield* fixture.call('compose_attach_image', upload(draft.id), 'bob');

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('preserves saved references when optional image content is invalid', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      fixture.replaceImage('outfit', new TextEncoder().encode('not an image'));

      yield* fixture.call('compose_attach_image', upload(draft.id));

      const saved = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(referencePurposes(saved), [OUTFIT_PURPOSE]);
    });
  });

  it.effect(
    'rejects the attachment that brings the stored image set over 20 MiB',
    () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();

        Array.forEach(NOISY_ROLES, (role) => {
          fixture.replaceImage(role, NOISY_PHOTO);
        });

        const draft = yield* fixture.draftWithImages;

        yield* Effect.forEach(
          Array.range(1, 4),
          (index) => {
            return fixture.tool(
              'compose_attach_image',
              upload(draft.id, {
                referenceKey: `outfit_${index}`,
              }),
            );
          },
          {
            concurrency: 1,
            discard: true,
          },
        );

        const failure = yield* fixture.toolError(
          'compose_attach_image',
          upload(draft.id, {
            referenceKey: 'outfit_5',
          }),
        );

        assert.match(failure.message, /20 MiB/u);
      });
    },
    IMAGE_WORK_TIMEOUT,
  );
});
