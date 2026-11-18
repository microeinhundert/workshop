import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { imageFile, caption, layout, png } from './helpers/images.mjs';
import { toolList } from '../worker/adapters/inbound/tool-contracts.ts';

const upload = (id, changes = {}) => ({
  draft_id: id,
  role: 'reference',
  reference_key: 'outfit',
  purpose: 'Use this outfit',
  file: imageFile('outfit'),
  ...changes,
});
async function prepared(t) {
  const f = studio(t);
  const { draft, ref } = await f.prepared();
  await f.attachReference(draft.id);
  await f.tool('compose_update', {
    draft_id: draft.id,
    prompt: caption + ' Use the outfit in <ref_image_2>.',
  });
  return { f, draft, ref };
}
async function completed(t) {
  const context = await prepared(t);
  const { f, ref } = context;
  await f.tool('compose_generate', ref);
  f.state.ready = true;
  await f.tool('compose_poll', ref);
  return context;
}
const payload = (f) => JSON.parse(f.requests('/flux-3-image').at(-1).arguments[1].body);

describe('Optional reference image attachments', () => {
  it('saves an outfit image with its key and purpose', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const saved = await f.attachReference(draft.id);
    assert.deepEqual(
      saved.references.map(({ key, purpose }) => ({ key, purpose })),
      [{ key: 'outfit', purpose: 'Use the clothing cut and fabric' }],
    );
  });

  it('stores the actual outfit bytes', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const saved = await f.attachReference(draft.id);
    assert.deepEqual(
      f.bucket.map.get(`users/alice/images/${saved.references[0].id}`).data,
      f.images.outfit,
    );
  });

  it('keeps the scene and person slots while attaching an outfit', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const saved = await f.attachReference(draft.id);
    assert.deepEqual([saved.scene, saved.person], [draft.scene, draft.person]);
  });

  it('maps the first optional image to image 3', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const saved = await f.attachReference(draft.id);
    assert.deepEqual(saved.reference_map.at(-1), {
      role: 'ref_image_2',
      key: 'outfit',
      purpose: 'Use the clothing cut and fabric',
      id: saved.references[0].id,
      tag: 'ref_image_2',
      image_number: 3,
    });
  });

  it('returns optional image bytes when reading the draft', async (t) => {
    const { f, draft } = await prepared(t);
    const read = await f.tool('compose_read', { draft_id: draft.id });
    assert.equal(
      read.images.ref_image_2.data,
      Buffer.from(f.images.outfit).toString('base64'),
    );
  });

  it('includes optional images in native MCP image content', async (t) => {
    const { f, draft } = await prepared(t);
    const read = await f.call('compose_read', { draft_id: draft.id });
    assert.equal(read.content.filter((item) => item.type === 'image').length, 3);
  });

  it('replaces a named reference in its existing slot', async (t) => {
    const { f, draft } = await prepared(t);
    await f.attachReference(draft.id, 'shoes', 'Use these shoes', 'accessory');
    const saved = await f.attachReference(
      draft.id,
      'outfit',
      'Use this new coat',
      'accessory',
    );
    assert.deepEqual(
      saved.references.map((item) => item.key),
      ['outfit', 'shoes'],
    );
  });

  it('preserves the saved caption for prompt revision after an attachment', async (t) => {
    const f = studio(t);
    const { draft } = await f.prepared();
    assert.equal((await f.attachReference(draft.id)).prompt, caption);
  });

  it('blocks generation until the new reference is reviewed in the prompt', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.prepared();
    await f.attachReference(draft.id);
    assert.equal((await f.api('compose_generate', ref)).status, 400);
  });

  it('does not call BFL when a reference is attached', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    await f.attachReference(draft.id);
    assert.equal(f.requests('bfl.ai').length, 0);
  });

  for (const [name, changes] of [
    ['a missing key', { reference_key: undefined }],
    ['a reserved key', { reference_key: 'scene' }],
    ['an unsafe key', { reference_key: '../outfit' }],
    ['a missing purpose', { purpose: undefined }],
    ['a blank purpose', { purpose: ' ' }],
    ['an oversized purpose', { purpose: 'x'.repeat(501) }],
  ]) {
    it(`rejects ${name} before downloading`, async (t) => {
      const f = studio(t);
      const draft = await f.tool('compose_create');
      await f.api('compose_attach_image', upload(draft.id, changes));
      assert.equal(f.fetch.mock.callCount(), 0);
    });
  }

  it('rejects a ninth optional reference before downloading', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    for (let n = 0; n < 8; n++) await f.attachReference(draft.id, `item_${n}`);
    f.fetch.mock.resetCalls();
    await f.api('compose_attach_image', upload(draft.id, { reference_key: 'ninth' }));
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('allows replacing an optional image at full capacity', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    for (let n = 0; n < 8; n++) await f.attachReference(draft.id, `item_${n}`);
    assert.equal((await f.attachReference(draft.id, 'item_0')).references.length, 8);
  });

  it('rejects another user before downloading an optional image', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    f.fetch.mock.resetCalls();
    await f.api('compose_attach_image', upload(draft.id), 'bob');
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('preserves saved references when optional image content is invalid', async (t) => {
    const { f, draft } = await prepared(t);
    const before = (await f.tool('compose_read', { draft_id: draft.id })).references;
    f.images.outfit = new TextEncoder().encode('not an image');
    await f.api('compose_attach_image', upload(draft.id));
    assert.deepEqual(
      (await f.tool('compose_read', { draft_id: draft.id })).references,
      before,
    );
  });

  it('rejects a combined image set over 20 MiB', async (t) => {
    const f = studio(t);
    for (const [role, size] of [
      ['scene', 9],
      ['person', 9],
      ['outfit', 3],
    ]) {
      f.images[role] = new Uint8Array(size * 1024 * 1024);
      f.images[role].set(png());
    }
    const draft = await f.draftWithImages();
    const response = await f.api('compose_attach_image', upload(draft.id));
    assert.match(response.body.error, /20 MiB/);
  });
});

describe('Optional references in generation and versioning', () => {
  it('sends scene, identity, then optional references in saved order', async (t) => {
    const { f, draft, ref } = await prepared(t);
    await f.attachReference(draft.id, 'shoes', 'Use these shoes', 'accessory');
    await f.tool('compose_update', {
      draft_id: draft.id,
      prompt: caption + ' Outfit from <ref_image_2>; shoes from <ref_image_3>.',
    });
    await f.tool('compose_generate', ref);
    assert.deepEqual(
      payload(f).images,
      ['scene', 'person', 'outfit', 'accessory'].map((role) =>
        Buffer.from(f.images[role]).toString('base64'),
      ),
    );
  });

  it('explains the named optional reference in the assembled prompt', async (t) => {
    const { f, ref } = await prepared(t);
    await f.tool('compose_generate', ref);
    assert.match(
      payload(f).prompt,
      /Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/,
    );
  });

  it('accepts a measured source box from an attached outfit image', async (t) => {
    const { f, draft, ref } = await prepared(t);
    const rows = [{ ...layout()[0], from: 'ref_image_2' }];
    await f.tool('compose_update', { draft_id: draft.id, boxes: rows });
    await f.tool('compose_generate', ref);
    assert.deepEqual(JSON.parse(payload(f).prompt.split('\n').at(-1)), rows);
  });

  it('rejects a prompt that names an unattached reference', async (t) => {
    const { f, draft } = await prepared(t);
    assert.equal(
      (
        await f.api('compose_update', {
          draft_id: draft.id,
          prompt: caption + ' Outfit from <ref_image_3>.',
        })
      ).status,
      400,
    );
  });

  it('rejects a box that names an unattached reference', async (t) => {
    const { f, draft } = await prepared(t);
    assert.equal(
      (
        await f.api('compose_update', {
          draft_id: draft.id,
          boxes: [{ ...layout()[0], from: 'ref_image_3' }],
        })
      ).status,
      400,
    );
  });

  it('shows optional-reference contributions in the version detail prompt', async (t) => {
    const { f, draft, ref } = await completed(t);
    const response = await f.request(`/results/${draft.id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.match(await response.text(), /for outfit: Use the clothing cut and fabric/);
  });

  it('rejects an optional reference with undersized dimensions', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    f.images.outfit = png({ width: 128 });
    assert.equal((await f.api('compose_attach_image', upload(draft.id))).status, 400);
  });

  it('keeps optional image snapshots in a fresh-version draft', async (t) => {
    const { f, draft, ref } = await completed(t);
    const before = (await f.tool('compose_read', { draft_id: draft.id })).references;
    await f.attachReference(draft.id, 'outfit', 'A later replacement', 'accessory');
    const child = await f.tool('compose_edit', {
      draft_id: draft.id,
      source_request_id: ref.request_id,
      instruction: 'Change the pose',
    });
    assert.deepEqual(child.references, before);
  });

  it('sends snapshotted outfit bytes in a fresh-version generation', async (t) => {
    const { f, draft, ref } = await completed(t);
    const child = await f.tool('compose_edit', {
      draft_id: draft.id,
      source_request_id: ref.request_id,
      instruction: 'Change the pose',
    });
    await f.tool('compose_update', {
      draft_id: child.id,
      prompt: caption + ' Use the outfit in <ref_image_2> with a new pose.',
    });
    await f.tool('compose_generate', {
      draft_id: child.id,
      request_id: 'fresh-outfit',
    });
    assert.equal(payload(f).images[2], Buffer.from(f.images.outfit).toString('base64'));
  });

  it('does not claim a paid request when a stored optional image is missing', async (t) => {
    const { f, draft, ref } = await prepared(t);
    const read = await f.tool('compose_read', { draft_id: draft.id });
    await f.bucket.delete(`users/alice/images/${read.references[0].id}`);
    await f.api('compose_generate', ref);
    assert.equal(
      await f.bucket.get(`users/alice/jobs/${draft.id}/${ref.request_id}`),
      null,
    );
  });

  it('keeps the standard two-image path compatible', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    assert.equal(payload(f).images.length, 2);
  });
});

describe('Removing an optional reference', () => {
  it('detaches only the named optional reference', async (t) => {
    const { f, draft } = await prepared(t);
    await f.attachReference(draft.id, 'shoes', 'Use the shoes', 'accessory');
    const saved = await f.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    assert.deepEqual(
      saved.references.map((item) => item.key),
      ['shoes'],
    );
  });

  it('returns the updated reference map after removal', async (t) => {
    const { f, draft } = await prepared(t);
    await f.attachReference(draft.id, 'shoes', 'Use the shoes', 'accessory');
    const saved = await f.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    assert.equal(
      saved.reference_map.find((item) => item.key === 'shoes').tag,
      'ref_image_2',
    );
  });

  it('requires the prompt and layout to be rebuilt after removal', async (t) => {
    const { f, draft, ref } = await prepared(t);
    await f.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    assert.equal((await f.api('compose_generate', ref)).status, 400);
  });

  it('preserves optional references in older version snapshots', async (t) => {
    const { f, draft, ref } = await completed(t);
    await f.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    const child = await f.tool('compose_edit', {
      draft_id: draft.id,
      source_request_id: ref.request_id,
      instruction: 'Change the pose',
    });
    assert.equal(child.references[0].key, 'outfit');
  });

  it('does not allow another user to remove a reference', async (t) => {
    const { f, draft } = await prepared(t);
    assert.equal(
      (
        await f.api(
          'compose_remove_reference',
          { draft_id: draft.id, reference_key: 'outfit' },
          'bob',
        )
      ).status,
      400,
    );
  });

  it('rejects removing a scene as an optional reference', async (t) => {
    const { f, draft } = await prepared(t);
    assert.equal(
      (
        await f.api('compose_remove_reference', {
          draft_id: draft.id,
          reference_key: 'scene',
        })
      ).status,
      400,
    );
  });

  it('exposes the optional-reference removal operation to MCP', () => {
    assert.deepEqual(
      toolList().find((tool) => tool.name === 'compose_remove_reference').inputSchema
        .required,
      ['draft_id', 'reference_key'],
    );
  });
});
