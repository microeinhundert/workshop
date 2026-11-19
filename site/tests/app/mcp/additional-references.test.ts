import { describe, it } from '@effect/vitest';
import { Array, Bytes, Effect, Option } from 'effect';
import { McpSchema } from 'effect/ai';
import { expect } from 'vite-plus/test';

import { storedBytes } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { png } from '#tests/helpers/images.ts';
import { prepared, referenceKeys, referencePurposes, upload } from '#tests/helpers/reference-scenarios.ts';
import { imageKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf } from '#tests/helpers/tool-outcomes.ts';
import type { WireArguments } from '#tests/helpers/wire.ts';

/**
 * Draft with both required images and every optional reference slot filled.
 */
const fullDraft = Effect.fn('fullDraft')(function* (fixture: Studio) {
  const draft = yield* fixture.draftWithImages;

  yield* Effect.forEach(
    Array.range(0, 7),
    (index) => {
      return fixture.attachReference(draft.id, { key: `item_${index}` });
    },
    { concurrency: 1, discard: true },
  );

  return draft;
});

describe('Optional reference image attachments', () => {
  it.effect('saves an outfit image with its key and purpose', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const withImages = yield* fixture.draftWithImages;
      const saved = yield* fixture.attachReference(withImages.id);
      expect(saved.references).toStrictEqual([expect.objectContaining({ key: 'outfit', purpose: 'Use the clothing cut and fabric' })]);
      expect(saved.references).toHaveLength(1);
    });
  });

  it.effect('stores the actual outfit bytes', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const withImages = yield* fixture.draftWithImages;
      const saved = yield* fixture.attachReference(withImages.id);
      const outfit = yield* Effect.fromOption(Array.head(saved.references));
      expect(storedBytes(fixture.bucket, imageKey(outfit.id))).toStrictEqual(Option.some(fixture.images.outfit));
    });
  });

  it.effect('keeps the scene and person slots while attaching an outfit', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      const saved = yield* fixture.attachReference(draft.id);
      expect([saved.scene, saved.person]).toStrictEqual([draft.scene, draft.person]);
    });
  });

  it.effect('maps the first optional image to image 3', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const withImages = yield* fixture.draftWithImages;
      const saved = yield* fixture.attachReference(withImages.id);
      const outfit = yield* Effect.fromOption(Array.head(saved.references));
      expect(Array.last(saved.reference_map)).toStrictEqual(
        Option.some({
          id: outfit.id,
          image_number: 3,
          key: 'outfit',
          purpose: 'Use the clothing cut and fabric',
          role: 'ref_image_2',
          tag: 'ref_image_2',
        }),
      );
    });
  });

  it.effect('returns optional image bytes when reading the draft', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      const images = yield* fixture.readImages(draft.id);
      expect(images).toContainEqual(fixture.images.outfit);
    });
  });

  it.effect('includes optional images in native MCP image content', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      const result = yield* fixture.call('compose_read', { draft_id: draft.id });
      expect(blocksOf(result, McpSchema.ImageContent)).toHaveLength(3);
    });
  });

  it.effect('replaces a named reference in its existing slot', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use these shoes' });
      const replaced = yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'outfit', purpose: 'Use this new coat' });
      expect(referenceKeys(replaced)).toStrictEqual(['outfit', 'shoes']);
    });
  });

  it.effect('preserves the saved caption for prompt revision after an attachment', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      expect((yield* fixture.attachReference(draft.id)).prompt).toBe(CAPTION);
    });
  });

  it.effect('blocks generation until the new reference is reviewed in the prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      yield* fixture.attachReference(draft.id);
      expect((yield* fixture.toolError('compose_generate', ref)).message).toBe('Save the complete revised composition prompt before generating this fresh version');
    });
  });

  it.effect('does not call BFL when a reference is attached', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const withImages = yield* fixture.draftWithImages;
      yield* fixture.attachReference(withImages.id);
      expect(fixture.requests('bfl.ai')).toHaveLength(0);
    });
  });

  it.effect.each<readonly [string, WireArguments]>([
    ['a missing key', { reference_key: undefined }],
    ['an unsafe key', { reference_key: '../outfit' }],
    ['a missing purpose', { purpose: undefined }],
  ])('rejects %s before downloading', ([, changes]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      yield* fixture.call('compose_attach_image', upload(draft.id, changes));
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('rejects a ninth optional reference before downloading', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fullDraft(fixture);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_attach_image', upload(draft.id, { reference_key: 'ninth' }));
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('allows replacing an optional image at full capacity', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fullDraft(fixture);
      expect((yield* fixture.attachReference(draft.id, { key: 'item_0' })).references).toHaveLength(8);
    });
  });

  it.effect('rejects another user before downloading an optional image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      fixture.fetch.mockClear();
      yield* fixture.call('compose_attach_image', upload(draft.id), 'bob');
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('preserves saved references when optional image content is invalid', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      fixture.replaceImage('outfit', new TextEncoder().encode('not an image'));
      yield* fixture.call('compose_attach_image', upload(draft.id));
      const saved = yield* fixture.tool('compose_read', { draft_id: draft.id });
      expect(referencePurposes(saved)).toStrictEqual([['outfit', 'Use the clothing cut and fabric']]);
    });
  });

  it.effect('rejects a combined image set over 20 MiB', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      for (const [role, mebibytes] of [
        ['scene', 9],
        ['person', 9],
        ['outfit', 3],
      ] as const) {
        const header = png();
        fixture.replaceImage(role, Bytes.concat([header, new Uint8Array(mebibytes * 1024 * 1024 - header.length)]));
      }

      const draft = yield* fixture.draftWithImages;
      expect((yield* fixture.toolError('compose_attach_image', upload(draft.id))).message).toMatch(/20 MiB/u);
    });
  });
});
