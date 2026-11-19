import { describe, it } from '@effect/vitest';
import { Array, Bytes, Effect, MutableRef, Option, String } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, imageKey, jobKey } from './helpers/addresses.ts';
import { isStored, removeStored, storedBytes } from './helpers/bucket.ts';
import { CAPTION, imageFile, layout, png } from './helpers/images.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { toolContract } from './helpers/tool-contracts.ts';
import { responseText } from './helpers/transport.ts';
import { decodeJson, type WireArguments } from './helpers/wire.ts';

/**
 * Tool arguments that attach the outfit image as an optional reference, with changes.
 */
const upload = (id: string, changes: WireArguments = {}): WireArguments => {
  return { draft_id: id, file: imageFile('outfit'), purpose: 'Use this outfit', reference_key: 'outfit', role: 'reference', ...changes };
};

/**
 * Keys of a draft's optional references, in saved order.
 */
const referenceKeys = (draft: any) => {
  return Array.map(draft.references, (item: any) => {
    return item.key;
  });
};

/**
 * Body of the most recent paid BFL submission, failing the test when nothing was submitted.
 */
const latestSubmission = Effect.fn('latestSubmission')(function* (fixture: Studio) {
  const submissions = yield* fixture.submissions;

  return Option.getOrThrow(Array.last(submissions));
});

/**
 * Ready-to-generate draft with an outfit reference that its prompt reviews.
 */
const prepared = Effect.gen(function* () {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;
  yield* fixture.attachReference(draft.id);
  yield* fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Use the outfit in <ref_image_2>.` });

  return { draft, fixture, ref };
});

/**
 * Prepared outfit draft whose first generation completed.
 */
const completed = Effect.gen(function* () {
  const context = yield* prepared;
  yield* context.fixture.tool('compose_generate', context.ref);
  MutableRef.set(context.fixture.state.ready, true);
  yield* context.fixture.tool('compose_poll', context.ref);

  return context;
});

/**
 * Starts a fresh version of a completed outfit generation.
 */
const freshVersion = ({ draft, fixture, ref }: Effect.Success<typeof completed>) => {
  return fixture.tool('compose_edit', { draft_id: draft.id, instruction: 'Change the pose', source_request_id: ref.request_id });
};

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

/**
 * Removes the outfit reference from a draft.
 */
const removeOutfit = (fixture: Studio, draftId: string) => {
  return fixture.tool('compose_remove_reference', { draft_id: draftId, reference_key: 'outfit' });
};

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
      expect(storedBytes(fixture.bucket, imageKey(saved.references[0].id))).toStrictEqual(Option.some(fixture.images.outfit));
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
      expect(Array.last(saved.reference_map)).toStrictEqual(
        Option.some({
          id: saved.references[0].id,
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
      expect(images).toContain(fixture.encodedImage('outfit'));
    });
  });

  it.effect('includes optional images in native MCP image content', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      const { content } = yield* fixture.call('compose_read', { draft_id: draft.id });
      expect(
        Array.filter(content, (item: any) => {
          return item.type === 'image';
        }),
      ).toHaveLength(3);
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
    ['a reserved key', { reference_key: 'scene' }],
    ['an unsafe key', { reference_key: '../outfit' }],
    ['a missing purpose', { purpose: undefined }],
    ['a blank purpose', { purpose: ' ' }],
    ['an oversized purpose', { purpose: String.repeat(501)('x') }],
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
      const before = (yield* fixture.tool('compose_read', { draft_id: draft.id })).references;
      fixture.replaceImage('outfit', new TextEncoder().encode('not an image'));
      yield* fixture.call('compose_attach_image', upload(draft.id));
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).references).toStrictEqual(before);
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

describe('Optional references in generation and versioning', () => {
  it.effect('sends scene, identity, then optional references in saved order', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use these shoes' });
      yield* fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Outfit from <ref_image_2>; shoes from <ref_image_3>.` });
      yield* fixture.tool('compose_generate', ref);
      expect((yield* latestSubmission(fixture)).images).toStrictEqual([fixture.encodedImage('scene'), fixture.encodedImage('person'), fixture.encodedImage('outfit'), fixture.encodedImage('accessory')]);
    });
  });

  it.effect('explains the named optional reference in the assembled prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* prepared;
      yield* fixture.tool('compose_generate', ref);
      expect((yield* latestSubmission(fixture)).prompt).toMatch(/Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('accepts a measured source box from an attached outfit image', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      const rows = [{ ...layout()[0], from: 'ref_image_2' }];
      yield* fixture.tool('compose_update', { boxes: rows, draft_id: draft.id });
      yield* fixture.tool('compose_generate', ref);
      const { prompt } = yield* latestSubmission(fixture);
      const sentLayout = yield* decodeJson(Array.lastNonEmpty(String.split(prompt, '\n')));
      expect(sentLayout).toStrictEqual(rows);
    });
  });

  it.effect('rejects a prompt that names an unattached reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      expect((yield* fixture.toolError('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Outfit from <ref_image_3>.` })).message).toBe(
        'The prompt or layout cites an image that is not attached; read the draft reference_map',
      );
    });
  });

  it.effect('rejects a box that names an unattached reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      expect((yield* fixture.toolError('compose_update', { boxes: [{ ...layout()[0], from: 'ref_image_3' }], draft_id: draft.id })).message).toBe('Box references must match an attached image in the draft reference_map');
    });
  });

  it.effect('shows optional-reference contributions in the version detail prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed;
      const response = yield* fixture.get(generationPath('results', ref));
      const page = yield* responseText(response);
      expect(page).toMatch(/for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('rejects an optional reference with undersized dimensions', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      fixture.replaceImage('outfit', png({ width: 128 }));
      expect((yield* fixture.toolError('compose_attach_image', upload(draft.id))).message).toBe('Images must be at least 256×256 and at most 16 megapixels');
    });
  });

  it.effect('keeps optional image snapshots in a fresh-version draft', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      const before = (yield* context.fixture.tool('compose_read', { draft_id: context.draft.id })).references;
      yield* context.fixture.attachReference(context.draft.id, { fileRole: 'accessory', key: 'outfit', purpose: 'A later replacement' });
      expect((yield* freshVersion(context)).references).toStrictEqual(before);
    });
  });

  it.effect('sends snapshotted outfit bytes in a fresh-version generation', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      const child = yield* freshVersion(context);
      yield* context.fixture.tool('compose_update', { draft_id: child.id, prompt: `${CAPTION} Use the outfit in <ref_image_2> with a new pose.` });
      yield* context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'fresh-outfit' });
      expect((yield* latestSubmission(context.fixture)).images[2]).toBe(context.fixture.encodedImage('outfit'));
    });
  });

  it.effect('does not claim a paid request when a stored optional image is missing', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      const read = yield* fixture.tool('compose_read', { draft_id: draft.id });
      yield* removeStored(fixture.bucket, imageKey(read.references[0].id));
      yield* fixture.call('compose_generate', ref);
      expect(isStored(fixture.bucket, jobKey(ref))).toBe(false);
    });
  });

  it.effect('keeps the standard two-image path compatible', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      expect((yield* latestSubmission(fixture)).images).toHaveLength(2);
    });
  });
});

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
      expect((yield* freshVersion(context)).references[0].key).toBe('outfit');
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

  it.effect('exposes the optional-reference removal operation to MCP', () => {
    return Effect.gen(function* () {
      expect((yield* toolContract('compose_remove_reference')).inputSchema.required).toStrictEqual(['draft_id', 'reference_key']);
    });
  });
});
