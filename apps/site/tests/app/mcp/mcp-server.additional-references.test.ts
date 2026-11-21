import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { png } from '@studio/test-kit/png-images.ts';
import { forgetCalls } from '@studio/test-kit/scripted-operation.ts';
import type { WireArguments } from '@studio/test-kit/wire.ts';
import { Array, Bytes, Effect } from 'effect';
import { McpSchema } from 'effect/ai';

import { storedBytes } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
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
 * Sizes in mebibytes of attachments that each pass alone but together exceed the 20 MiB image set limit.
 */
const OVERSIZED_SET = [
  {
    mebibytes: 9,
    role: 'scene',
  },
  {
    mebibytes: 9,
    role: 'person',
  },
  {
    mebibytes: 3,
    role: 'outfit',
  },
] as const;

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
  const outfit = yield* Effect.fromOption(Array.head(saved.references));

  return {
    draft,
    fixture,
    outfit,
    saved,
  };
});

/**
 * A PNG of the given size in mebibytes.
 */
const pngOfMebibytes = (mebibytes: number) => {
  const header = png();

  return Bytes.concat([header, new Uint8Array(mebibytes * 1024 * 1024 - header.length)]);
};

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

      assertSome(storedBytes(fixture.bucket, imageKey(outfit.id)), fixture.images.outfit);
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

      assert.deepInclude(images, fixture.images.outfit);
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

  it.effect('rejects a combined image set over 20 MiB', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      for (const { mebibytes, role } of OVERSIZED_SET) {
        fixture.replaceImage(role, pngOfMebibytes(mebibytes));
      }

      const draft = yield* fixture.draftWithImages;

      const failure = yield* fixture.toolError('compose_attach_image', upload(draft.id));

      assert.match(failure.message, /20 MiB/u);
    });
  });
});
