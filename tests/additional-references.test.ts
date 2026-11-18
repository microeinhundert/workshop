import { Array, Bytes, MutableRef, Option, Schema, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { generationPath, imageKey, jobKey } from './helpers/addresses.ts';
import { storedBytes } from './helpers/bucket.ts';
import { CAPTION, imageFile, layout, png } from './helpers/images.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { toolContract } from './helpers/tool-contracts.ts';
import type { WireArguments } from './helpers/wire.ts';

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
 * Parses the JSON layout that ends an assembled BFL prompt.
 */
const decodeLayout = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

/**
 * Body of the most recent paid BFL submission, failing the test when nothing was submitted.
 */
const latestSubmission = (fixture: Studio) => {
  return Option.getOrThrow(Array.last(fixture.submissions()));
};

/**
 * Ready-to-generate draft with an outfit reference that its prompt reviews.
 */
const prepared = async () => {
  const fixture = studio();
  const { draft, ref } = await fixture.prepared();
  await fixture.attachReference(draft.id);
  await fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Use the outfit in <ref_image_2>.` });

  return { draft, fixture, ref };
};

/**
 * Prepared outfit draft whose first generation completed.
 */
const completed = async () => {
  const context = await prepared();
  await context.fixture.tool('compose_generate', context.ref);
  MutableRef.set(context.fixture.state.ready, true);
  await context.fixture.tool('compose_poll', context.ref);

  return context;
};

/**
 * Starts a fresh version of a completed outfit generation.
 */
const freshVersion = async ({ draft, fixture, ref }: Awaited<ReturnType<typeof completed>>) => {
  return await fixture.tool('compose_edit', { draft_id: draft.id, instruction: 'Change the pose', source_request_id: ref.request_id });
};

/**
 * Draft with both required images and every optional reference slot filled.
 */
const fullDraft = async (fixture: Studio) => {
  const draft = await fixture.draftWithImages();

  for (const index of Array.range(0, 7)) {
    await fixture.attachReference(draft.id, { key: `item_${index}` });
  }

  return draft;
};

/**
 * Removes the outfit reference from a draft.
 */
const removeOutfit = async (fixture: Studio, draftId: string) => {
  return await fixture.tool('compose_remove_reference', { draft_id: draftId, reference_key: 'outfit' });
};

describe('Optional reference image attachments', () => {
  it('saves an outfit image with its key and purpose', async () => {
    const fixture = studio();
    const saved = await fixture.attachReference((await fixture.draftWithImages()).id);
    expect(saved.references).toStrictEqual([expect.objectContaining({ key: 'outfit', purpose: 'Use the clothing cut and fabric' })]);
    expect(saved.references).toHaveLength(1);
  });

  it('stores the actual outfit bytes', async () => {
    const fixture = studio();
    const saved = await fixture.attachReference((await fixture.draftWithImages()).id);
    expect(storedBytes(fixture.bucket, imageKey(saved.references[0].id))).toStrictEqual(Option.some(fixture.images.outfit));
  });

  it('keeps the scene and person slots while attaching an outfit', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    const saved = await fixture.attachReference(draft.id);
    expect([saved.scene, saved.person]).toStrictEqual([draft.scene, draft.person]);
  });

  it('maps the first optional image to image 3', async () => {
    const fixture = studio();
    const saved = await fixture.attachReference((await fixture.draftWithImages()).id);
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

  it('returns optional image bytes when reading the draft', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).images.ref_image_2.data).toBe(fixture.encodedImage('outfit'));
  });

  it('includes optional images in native MCP image content', async () => {
    const { draft, fixture } = await prepared();
    const { content } = await fixture.call('compose_read', { draft_id: draft.id });
    expect(
      Array.filter(content, (item: any) => {
        return item.type === 'image';
      }),
    ).toHaveLength(3);
  });

  it('replaces a named reference in its existing slot', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use these shoes' });
    expect(referenceKeys(await fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'outfit', purpose: 'Use this new coat' }))).toStrictEqual(['outfit', 'shoes']);
  });

  it('preserves the saved caption for prompt revision after an attachment', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    expect((await fixture.attachReference(draft.id)).prompt).toBe(CAPTION);
  });

  it('blocks generation until the new reference is reviewed in the prompt', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    await fixture.attachReference(draft.id);
    expect((await fixture.api('compose_generate', ref)).status).toBe(400);
  });

  it('does not call BFL when a reference is attached', async () => {
    const fixture = studio();
    await fixture.attachReference((await fixture.draftWithImages()).id);
    expect(fixture.requests('bfl.ai')).toHaveLength(0);
  });

  it.each<readonly [string, WireArguments]>([
    ['a missing key', { reference_key: undefined }],
    ['a reserved key', { reference_key: 'scene' }],
    ['an unsafe key', { reference_key: '../outfit' }],
    ['a missing purpose', { purpose: undefined }],
    ['a blank purpose', { purpose: ' ' }],
    ['an oversized purpose', { purpose: String.repeat(501)('x') }],
  ])('rejects %s before downloading', async (_, changes) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    await fixture.api('compose_attach_image', upload(draft.id, changes));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('rejects a ninth optional reference before downloading', async () => {
    const fixture = studio();
    const draft = await fullDraft(fixture);
    fixture.fetch.mockClear();
    await fixture.api('compose_attach_image', upload(draft.id, { reference_key: 'ninth' }));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('allows replacing an optional image at full capacity', async () => {
    const fixture = studio();
    const draft = await fullDraft(fixture);
    expect((await fixture.attachReference(draft.id, { key: 'item_0' })).references).toHaveLength(8);
  });

  it('rejects another user before downloading an optional image', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    fixture.fetch.mockClear();
    await fixture.api('compose_attach_image', upload(draft.id), 'bob');
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('preserves saved references when optional image content is invalid', async () => {
    const { draft, fixture } = await prepared();
    const before = (await fixture.tool('compose_read', { draft_id: draft.id })).references;
    fixture.replaceImage('outfit', new TextEncoder().encode('not an image'));
    await fixture.api('compose_attach_image', upload(draft.id));
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).references).toStrictEqual(before);
  });

  it('rejects a combined image set over 20 MiB', async () => {
    const fixture = studio();

    for (const [role, mebibytes] of [
      ['scene', 9],
      ['person', 9],
      ['outfit', 3],
    ] as const) {
      const header = png();
      fixture.replaceImage(role, Bytes.concat([header, new Uint8Array(mebibytes * 1024 * 1024 - header.length)]));
    }

    const draft = await fixture.draftWithImages();
    expect((await fixture.api('compose_attach_image', upload(draft.id))).body.error).toMatch(/20 MiB/u);
  });
});

describe('Optional references in generation and versioning', () => {
  it('sends scene, identity, then optional references in saved order', async () => {
    const { draft, fixture, ref } = await prepared();
    await fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use these shoes' });
    await fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Outfit from <ref_image_2>; shoes from <ref_image_3>.` });
    await fixture.tool('compose_generate', ref);
    expect(latestSubmission(fixture).images).toStrictEqual([fixture.encodedImage('scene'), fixture.encodedImage('person'), fixture.encodedImage('outfit'), fixture.encodedImage('accessory')]);
  });

  it('explains the named optional reference in the assembled prompt', async () => {
    const { fixture, ref } = await prepared();
    await fixture.tool('compose_generate', ref);
    expect(latestSubmission(fixture).prompt).toMatch(/Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/u);
  });

  it('accepts a measured source box from an attached outfit image', async () => {
    const { draft, fixture, ref } = await prepared();
    const rows = [{ ...layout()[0], from: 'ref_image_2' }];
    await fixture.tool('compose_update', { boxes: rows, draft_id: draft.id });
    await fixture.tool('compose_generate', ref);
    expect(decodeLayout(Array.lastNonEmpty(String.split(latestSubmission(fixture).prompt, '\n')))).toStrictEqual(rows);
  });

  it('rejects a prompt that names an unattached reference', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.api('compose_update', { draft_id: draft.id, prompt: `${CAPTION} Outfit from <ref_image_3>.` })).status).toBe(400);
  });

  it('rejects a box that names an unattached reference', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.api('compose_update', { boxes: [{ ...layout()[0], from: 'ref_image_3' }], draft_id: draft.id })).status).toBe(400);
  });

  it('shows optional-reference contributions in the version detail prompt', async () => {
    const { fixture, ref } = await completed();
    await expect((await fixture.get(generationPath('results', ref))).text()).resolves.toMatch(/for outfit: Use the clothing cut and fabric/u);
  });

  it('rejects an optional reference with undersized dimensions', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    fixture.replaceImage('outfit', png({ width: 128 }));
    expect((await fixture.api('compose_attach_image', upload(draft.id))).status).toBe(400);
  });

  it('keeps optional image snapshots in a fresh-version draft', async () => {
    const context = await completed();
    const before = (await context.fixture.tool('compose_read', { draft_id: context.draft.id })).references;
    await context.fixture.attachReference(context.draft.id, { fileRole: 'accessory', key: 'outfit', purpose: 'A later replacement' });
    expect((await freshVersion(context)).references).toStrictEqual(before);
  });

  it('sends snapshotted outfit bytes in a fresh-version generation', async () => {
    const context = await completed();
    const child = await freshVersion(context);
    await context.fixture.tool('compose_update', { draft_id: child.id, prompt: `${CAPTION} Use the outfit in <ref_image_2> with a new pose.` });
    await context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'fresh-outfit' });
    expect(latestSubmission(context.fixture).images[2]).toBe(context.fixture.encodedImage('outfit'));
  });

  it('does not claim a paid request when a stored optional image is missing', async () => {
    const { draft, fixture, ref } = await prepared();
    const read = await fixture.tool('compose_read', { draft_id: draft.id });
    await fixture.bucket.delete(imageKey(read.references[0].id));
    await fixture.api('compose_generate', ref);
    await expect(fixture.bucket.get(jobKey(ref))).resolves.toBeNull();
  });

  it('keeps the standard two-image path compatible', async () => {
    const fixture = studio();
    await fixture.submitted();
    expect(latestSubmission(fixture).images).toHaveLength(2);
  });
});

describe('Removing an optional reference', () => {
  it('detaches only the named optional reference', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use the shoes' });
    expect(referenceKeys(await removeOutfit(fixture, draft.id))).toStrictEqual(['shoes']);
  });

  it('returns the updated reference map after removal', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use the shoes' });
    expect((await removeOutfit(fixture, draft.id)).reference_map).toContainEqual(expect.objectContaining({ key: 'shoes', tag: 'ref_image_2' }));
  });

  it('requires the prompt and layout to be rebuilt after removal', async () => {
    const { draft, fixture, ref } = await prepared();
    await removeOutfit(fixture, draft.id);
    expect((await fixture.api('compose_generate', ref)).status).toBe(400);
  });

  it('preserves optional references in older version snapshots', async () => {
    const context = await completed();
    await removeOutfit(context.fixture, context.draft.id);
    expect((await freshVersion(context)).references[0].key).toBe('outfit');
  });

  it('does not allow another user to remove a reference', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.api('compose_remove_reference', { draft_id: draft.id, reference_key: 'outfit' }, 'bob')).status).toBe(404);
  });

  it('rejects removing a scene as an optional reference', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.api('compose_remove_reference', { draft_id: draft.id, reference_key: 'scene' })).status).toBe(400);
  });

  it('exposes the optional-reference removal operation to MCP', () => {
    expect(toolContract('compose_remove_reference').inputSchema.required).toStrictEqual(['draft_id', 'reference_key']);
  });
});
