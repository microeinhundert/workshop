import { describe, expect, it } from 'vite-plus/test';

import { imageFile, png } from './helpers/images';
import { studio } from './helpers/studio';

type Role = 'person' | 'scene';

const ROLES: Role[] = ['scene', 'person'];

const storedText = (fixture: ReturnType<typeof studio>, key: string) => {
  return new TextDecoder().decode(fixture.bucket.objects.get(key)?.data);
};

describe('Draft image attachments', () => {
  it.each(ROLES)('saves a %s attachment on the intended draft', async (role) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const attached = await fixture.attach(draft.id, role);
    const read = await fixture.tool('compose_read', { draft_id: draft.id });
    expect(read.images[role].id).toBe(attached[role].id);
  });

  it.each(ROLES)('stores the downloaded %s bytes', async (role) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const attached = await fixture.attach(draft.id, role);
    const asset = fixture.bucket.objects.get(`users/alice/images/${attached[role].id}`);
    expect(asset?.data).toStrictEqual(fixture.images[role]);
  });

  it.each<[Role, number]>([
    ['scene', 384],
    ['person', 512],
  ])('returns the saved %s image dimensions and format', async (role, height) => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const attached = await fixture.attach(draft.id, role);
    expect({ height: attached[role].height, mime: attached[role].mime, width: attached[role].width }).toStrictEqual({
      height,
      mime: 'image/png',
      width: 512,
    });
  });

  it('assigns different asset IDs to the two reference slots', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    expect(draft.scene.id).not.toBe(draft.person.id);
  });

  it('does not persist a temporary signed download URL', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    expect(storedText(fixture, `users/alice/drafts/${draft.id}`)).not.toContain('test-private');
  });

  it('does not persist the host’s conversation file ID', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    expect(storedText(fixture, `users/alice/drafts/${draft.id}`)).not.toContain(imageFile().file_id);
  });

  it('authorizes draft ownership before downloading an attachment', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const response = await fixture.api(
      'compose_attach_image',
      {
        draft_id: draft.id,
        file: imageFile(),
        role: 'scene',
      },
      'bob',
    );
    expect(response.status).toBe(404);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('requires authentication before downloading an attachment', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const response = await fixture.request('/mcp', {
      body: {
        id: 1,
        jsonrpc: '2.0',
        method: 'tools/call',
        params: {
          arguments: {
            draft_id: draft.id,
            file: imageFile(),
            role: 'scene',
          },
          name: 'compose_attach_image',
        },
      },
      user: null,
    });
    const { result }: any = await response.json();
    expect(result.content[0].text).toMatch(/Sign in/u);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('rejects an invalid role before downloading', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const response: any = await fixture.api('compose_attach_image', {
      draft_id: draft.id,
      file: imageFile(),
      role: 'invalid',
    });
    expect(response.body.error).toMatch(/role/u);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it.each<[string, () => Response]>([
    [
      'an inaccessible file',
      () => {
        return new Response(null, { status: 403 });
      },
    ],
    [
      'invalid dimensions',
      () => {
        return new Response(png({ width: 100 }));
      },
    ],
    [
      'invalid image content',
      () => {
        return new Response('<html>Not an image</html>');
      },
    ],
  ])('preserves existing references after %s', async (_, respond) => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(respond());
    });
    await fixture.api('compose_attach_image', {
      draft_id: draft.id,
      file: imageFile(),
      role: 'scene',
    });
    const read = await fixture.tool('compose_read', { draft_id: draft.id });
    expect({ person: read.person, scene: read.scene }).toStrictEqual({ person: draft.person, scene: draft.scene });
  });

  it('does not call BFL while attaching references', async () => {
    const fixture = studio();
    await fixture.draftWithImages();
    expect(fixture.requests('bfl.ai')).toHaveLength(0);
  });
});

describe('Regional ChatGPT attachment persistence', () => {
  it('saves the regional-host attachment into the intended draft slot', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    fixture.fetch.mockImplementation(async () => {
      return await Promise.resolve(new Response(fixture.images.scene));
    });
    const attached = await fixture.tool('compose_attach_image', {
      draft_id: draft.id,
      file: {
        ...imageFile(),
        download_url: 'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private',
      },
      role: 'scene',
    });
    const stored = fixture.bucket.objects.get(`users/alice/images/${attached.scene.id}`);
    expect(stored?.data).toStrictEqual(fixture.images.scene);
  });
});
