import { describe, expect, it } from 'vite-plus/test';

import { toolList } from '@/app/mcp/tool-contracts';

import { caption, imageFile, layout, png } from './helpers/images';
import { studio } from './helpers/studio';

type Fixture = ReturnType<typeof studio>;

const upload = (id: string, changes: Record<string, unknown> = {}) => {
  return {
    draft_id: id,
    file: imageFile('outfit'),
    purpose: 'Use this outfit',
    reference_key: 'outfit',
    role: 'reference',
    ...changes,
  };
};

const prepared = async () => {
  const fixture = studio();
  const { draft, ref } = await fixture.prepared();
  await fixture.attachReference(draft.id);
  await fixture.tool('compose_update', {
    draft_id: draft.id,
    prompt: `${caption} Use the outfit in <ref_image_2>.`,
  });
  return { draft, fixture, ref };
};

const completed = async () => {
  const context = await prepared();
  const { fixture, ref } = context;
  await fixture.tool('compose_generate', ref);
  fixture.state.ready = true;
  await fixture.tool('compose_poll', ref);
  return context;
};

const payload = (fixture: Fixture): any => {
  return JSON.parse(fixture.requests('/flux-3-image').at(-1)?.init?.body as string);
};

describe('Optional reference image attachments', () => {
  it('saves an outfit image with its key and purpose', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    const saved = await fixture.attachReference(draft.id);
    expect(
      saved.references.map(({ key, purpose }: any) => {
        return { key, purpose };
      }),
    ).toStrictEqual([{ key: 'outfit', purpose: 'Use the clothing cut and fabric' }]);
  });

  it('stores the actual outfit bytes', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    const saved = await fixture.attachReference(draft.id);
    expect(fixture.bucket.objects.get(`users/alice/images/${saved.references[0].id}`)?.data).toStrictEqual(fixture.images.outfit);
  });

  it('keeps the scene and person slots while attaching an outfit', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    const saved = await fixture.attachReference(draft.id);
    expect([saved.scene, saved.person]).toStrictEqual([draft.scene, draft.person]);
  });

  it('maps the first optional image to image 3', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    const saved = await fixture.attachReference(draft.id);
    expect(saved.reference_map.at(-1)).toStrictEqual({
      id: saved.references[0].id,
      image_number: 3,
      key: 'outfit',
      purpose: 'Use the clothing cut and fabric',
      role: 'ref_image_2',
      tag: 'ref_image_2',
    });
  });

  it('returns optional image bytes when reading the draft', async () => {
    const { draft, fixture } = await prepared();
    const read = await fixture.tool('compose_read', { draft_id: draft.id });
    expect(read.images.ref_image_2.data).toBe(Buffer.from(fixture.images.outfit).toString('base64'));
  });

  it('includes optional images in native MCP image content', async () => {
    const { draft, fixture } = await prepared();
    const read = await fixture.call('compose_read', { draft_id: draft.id });
    expect(
      read.content.filter((item: any) => {
        return item.type === 'image';
      }),
    ).toHaveLength(3);
  });

  it('replaces a named reference in its existing slot', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, 'shoes', 'Use these shoes', 'accessory');
    const saved = await fixture.attachReference(draft.id, 'outfit', 'Use this new coat', 'accessory');
    expect(
      saved.references.map((item: any) => {
        return item.key;
      }),
    ).toStrictEqual(['outfit', 'shoes']);
  });

  it('preserves the saved caption for prompt revision after an attachment', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    expect((await fixture.attachReference(draft.id)).prompt).toBe(caption);
  });

  it('blocks generation until the new reference is reviewed in the prompt', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    await fixture.attachReference(draft.id);
    expect((await fixture.api('compose_generate', ref)).status).toBe(400);
  });

  it('does not call BFL when a reference is attached', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    await fixture.attachReference(draft.id);
    expect(fixture.requests('bfl.ai')).toHaveLength(0);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a missing key', { reference_key: undefined }],
    ['a reserved key', { reference_key: 'scene' }],
    ['an unsafe key', { reference_key: '../outfit' }],
    ['a missing purpose', { purpose: undefined }],
    ['a blank purpose', { purpose: ' ' }],
    ['an oversized purpose', { purpose: 'x'.repeat(501) }],
  ])('rejects %s before downloading', async (_, changes) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    await fixture.api('compose_attach_image', upload(draft.id, changes));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('rejects a ninth optional reference before downloading', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    for (let index = 0; index < 8; index++) {
      await fixture.attachReference(draft.id, `item_${index}`);
    }
    fixture.fetch.mockClear();
    await fixture.api('compose_attach_image', upload(draft.id, { reference_key: 'ninth' }));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('allows replacing an optional image at full capacity', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    for (let index = 0; index < 8; index++) {
      await fixture.attachReference(draft.id, `item_${index}`);
    }
    expect((await fixture.attachReference(draft.id, 'item_0')).references).toHaveLength(8);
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
    fixture.images.outfit = new TextEncoder().encode('not an image');
    await fixture.api('compose_attach_image', upload(draft.id));
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).references).toStrictEqual(before);
  });

  it('rejects a combined image set over 20 MiB', async () => {
    const fixture = studio();
    const sizes: [keyof Fixture['images'], number][] = [
      ['scene', 9],
      ['person', 9],
      ['outfit', 3],
    ];
    for (const [role, size] of sizes) {
      fixture.images[role] = new Uint8Array(size * 1024 * 1024);
      fixture.images[role].set(png());
    }
    const draft = await fixture.draftWithImages();
    const response: any = await fixture.api('compose_attach_image', upload(draft.id));
    expect(response.body.error).toMatch(/20 MiB/u);
  });
});

describe('Optional references in generation and versioning', () => {
  it('sends scene, identity, then optional references in saved order', async () => {
    const { draft, fixture, ref } = await prepared();
    await fixture.attachReference(draft.id, 'shoes', 'Use these shoes', 'accessory');
    await fixture.tool('compose_update', {
      draft_id: draft.id,
      prompt: `${caption} Outfit from <ref_image_2>; shoes from <ref_image_3>.`,
    });
    await fixture.tool('compose_generate', ref);
    const roles: (keyof Fixture['images'])[] = ['scene', 'person', 'outfit', 'accessory'];
    expect(payload(fixture).images).toStrictEqual(
      roles.map((role) => {
        return Buffer.from(fixture.images[role]).toString('base64');
      }),
    );
  });

  it('explains the named optional reference in the assembled prompt', async () => {
    const { fixture, ref } = await prepared();
    await fixture.tool('compose_generate', ref);
    expect(payload(fixture).prompt).toMatch(/Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/u);
  });

  it('accepts a measured source box from an attached outfit image', async () => {
    const { draft, fixture, ref } = await prepared();
    const rows = [{ ...layout()[0], from: 'ref_image_2' }];
    await fixture.tool('compose_update', { boxes: rows, draft_id: draft.id });
    await fixture.tool('compose_generate', ref);
    expect(JSON.parse(payload(fixture).prompt.split('\n').at(-1))).toStrictEqual(rows);
  });

  it('rejects a prompt that names an unattached reference', async () => {
    const { draft, fixture } = await prepared();
    const response = await fixture.api('compose_update', {
      draft_id: draft.id,
      prompt: `${caption} Outfit from <ref_image_3>.`,
    });
    expect(response.status).toBe(400);
  });

  it('rejects a box that names an unattached reference', async () => {
    const { draft, fixture } = await prepared();
    const response = await fixture.api('compose_update', {
      boxes: [{ ...layout()[0], from: 'ref_image_3' }],
      draft_id: draft.id,
    });
    expect(response.status).toBe(400);
  });

  it('shows optional-reference contributions in the version detail prompt', async () => {
    const { draft, fixture, ref } = await completed();
    const response = await fixture.request(`/results/${draft.id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(response.text()).resolves.toMatch(/for outfit: Use the clothing cut and fabric/u);
  });

  it('rejects an optional reference with undersized dimensions', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    fixture.images.outfit = png({ width: 128 });
    expect((await fixture.api('compose_attach_image', upload(draft.id))).status).toBe(400);
  });

  it('keeps optional image snapshots in a fresh-version draft', async () => {
    const { draft, fixture, ref } = await completed();
    const before = (await fixture.tool('compose_read', { draft_id: draft.id })).references;
    await fixture.attachReference(draft.id, 'outfit', 'A later replacement', 'accessory');
    const child = await fixture.tool('compose_edit', {
      draft_id: draft.id,
      instruction: 'Change the pose',
      source_request_id: ref.request_id,
    });
    expect(child.references).toStrictEqual(before);
  });

  it('sends snapshotted outfit bytes in a fresh-version generation', async () => {
    const { draft, fixture, ref } = await completed();
    const child = await fixture.tool('compose_edit', {
      draft_id: draft.id,
      instruction: 'Change the pose',
      source_request_id: ref.request_id,
    });
    await fixture.tool('compose_update', {
      draft_id: child.id,
      prompt: `${caption} Use the outfit in <ref_image_2> with a new pose.`,
    });
    await fixture.tool('compose_generate', {
      draft_id: child.id,
      request_id: 'fresh-outfit',
    });
    expect(payload(fixture).images[2]).toBe(Buffer.from(fixture.images.outfit).toString('base64'));
  });

  it('does not claim a paid request when a stored optional image is missing', async () => {
    const { draft, fixture, ref } = await prepared();
    const read = await fixture.tool('compose_read', { draft_id: draft.id });
    await fixture.bucket.delete(`users/alice/images/${read.references[0].id}`);
    await fixture.api('compose_generate', ref);
    await expect(fixture.bucket.get(`users/alice/jobs/${draft.id}/${ref.request_id}`)).resolves.toBeNull();
  });

  it('keeps the standard two-image path compatible', async () => {
    const fixture = studio();
    await fixture.submitted();
    expect(payload(fixture).images).toHaveLength(2);
  });
});

describe('Removing an optional reference', () => {
  it('detaches only the named optional reference', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, 'shoes', 'Use the shoes', 'accessory');
    const saved = await fixture.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    expect(
      saved.references.map((item: any) => {
        return item.key;
      }),
    ).toStrictEqual(['shoes']);
  });

  it('returns the updated reference map after removal', async () => {
    const { draft, fixture } = await prepared();
    await fixture.attachReference(draft.id, 'shoes', 'Use the shoes', 'accessory');
    const saved = await fixture.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    expect(
      saved.reference_map.find((item: any) => {
        return item.key === 'shoes';
      }).tag,
    ).toBe('ref_image_2');
  });

  it('requires the prompt and layout to be rebuilt after removal', async () => {
    const { draft, fixture, ref } = await prepared();
    await fixture.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    expect((await fixture.api('compose_generate', ref)).status).toBe(400);
  });

  it('preserves optional references in older version snapshots', async () => {
    const { draft, fixture, ref } = await completed();
    await fixture.tool('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'outfit',
    });
    const child = await fixture.tool('compose_edit', {
      draft_id: draft.id,
      instruction: 'Change the pose',
      source_request_id: ref.request_id,
    });
    expect(child.references[0].key).toBe('outfit');
  });

  it('does not allow another user to remove a reference', async () => {
    const { draft, fixture } = await prepared();
    expect((await fixture.api('compose_remove_reference', { draft_id: draft.id, reference_key: 'outfit' }, 'bob')).status).toBe(404);
  });

  it('rejects removing a scene as an optional reference', async () => {
    const { draft, fixture } = await prepared();
    const response = await fixture.api('compose_remove_reference', {
      draft_id: draft.id,
      reference_key: 'scene',
    });
    expect(response.status).toBe(400);
  });

  it('exposes the optional-reference removal operation to MCP', () => {
    expect(
      toolList().find((tool) => {
        return tool.name === 'compose_remove_reference';
      })?.inputSchema.required,
    ).toStrictEqual(['draft_id', 'reference_key']);
  });
});
