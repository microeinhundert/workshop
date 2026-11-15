import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { imageFile, png } from './helpers/images.mjs';

describe('Draft image attachments', () => {
  for (const role of ['scene', 'person']) {
    it(`saves a ${role} attachment on the intended draft`, async (t) => {
      const f = studio(t);
      const draft = await f.tool('compose_create');
      const attached = await f.attach(draft.id, role);
      const read = await f.tool('compose_read', { draft_id: draft.id });
      assert.equal(read.images[role].id, attached[role].id);
    });

    it(`stores the downloaded ${role} bytes`, async (t) => {
      const f = studio(t);
      const draft = await f.tool('compose_create');
      const attached = await f.attach(draft.id, role);
      const asset = f.bucket.map.get(`users/alice/images/${attached[role].id}`);
      assert.deepEqual(asset.data, f.images[role]);
    });

    it(`returns the saved ${role} image dimensions and format`, async (t) => {
      const f = studio(t);
      const draft = await f.tool('compose_create');
      const attached = await f.attach(draft.id, role);
      const { width, height, mime } = attached[role];
      assert.deepEqual(
        { width, height, mime },
        {
          width: 512,
          height: role === 'scene' ? 384 : 512,
          mime: 'image/png',
        },
      );
    });
  }

  it('assigns different asset IDs to the two reference slots', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    assert.notEqual(draft.scene.id, draft.person.id);
  });

  it('does not persist a temporary signed download URL', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const stored = new TextDecoder().decode(
      f.bucket.map.get(`users/alice/drafts/${draft.id}`).data,
    );
    assert.ok(!stored.includes('test-private'));
  });

  it('does not persist the host’s conversation file ID', async (t) => {
    const f = studio(t);
    const draft = await f.draftWithImages();
    const stored = new TextDecoder().decode(
      f.bucket.map.get(`users/alice/drafts/${draft.id}`).data,
    );
    assert.ok(!stored.includes(imageFile().file_id));
  });

  it('authorizes draft ownership before downloading an attachment', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    const response = await f.api(
      'compose_attach_image',
      {
        draft_id: draft.id,
        role: 'scene',
        file: imageFile(),
      },
      'bob',
    );
    assert.equal(response.status, 400);
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('requires authentication before downloading an attachment', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    const response = await f.call(
      'compose_attach_image',
      {
        draft_id: draft.id,
        role: 'scene',
        file: imageFile(),
      },
      null,
    );
    assert.match(response.content[0].text, /Sign in/);
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('rejects an invalid role before downloading', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    const response = await f.api('compose_attach_image', {
      draft_id: draft.id,
      role: 'invalid',
      file: imageFile(),
    });
    assert.match(response.body.error, /role/);
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  for (const [name, respond] of [
    ['an inaccessible file', () => new Response(null, { status: 403 })],
    ['invalid dimensions', () => new Response(png({ width: 100 }))],
    ['invalid image content', () => new Response('<html>Not an image</html>')],
  ]) {
    it(`preserves existing references after ${name}`, async (t) => {
      const f = studio(t);
      const draft = await f.draftWithImages();
      f.fetch.mock.mockImplementation(respond);
      await f.api('compose_attach_image', {
        draft_id: draft.id,
        role: 'scene',
        file: imageFile(),
      });
      const read = await f.tool('compose_read', { draft_id: draft.id });
      assert.deepEqual(
        { scene: read.scene, person: read.person },
        { scene: draft.scene, person: draft.person },
      );
    });
  }

  it('does not call BFL while attaching references', async (t) => {
    const f = studio(t);
    await f.draftWithImages();
    assert.equal(f.requests('bfl.ai').length, 0);
  });
});

describe('Regional ChatGPT attachment persistence', () => {
  it('saves the regional-host attachment into the intended draft slot', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    f.fetch.mock.mockImplementation(async () => new Response(f.images.scene));
    const attached = await f.tool('compose_attach_image', {
      draft_id: draft.id,
      role: 'scene',
      file: {
        ...imageFile(),
        download_url:
          'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private',
      },
    });
    const stored = f.bucket.map.get(`users/alice/images/${attached.scene.id}`);
    assert.deepEqual(stored.data, f.images.scene);
  });
});
