import { Option } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { draftKey, imageKey } from './helpers/addresses.ts';
import { storedBytes, storedText } from './helpers/bucket.ts';
import { imageFile, png } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';

/**
 * Required reference slot of a draft.
 */
type Role = 'person' | 'scene';

/**
 * Both required reference slots.
 */
const ROLES: readonly Role[] = ['scene', 'person'];

/**
 * Creates an empty draft and attaches the fixture image of one role.
 */
const attachedTo = async (role: Role) => {
  const fixture = studio();
  const draft = await fixture.tool('compose_create');
  const attached = await fixture.attach(draft.id, role);

  return { attached, draft, fixture };
};

/**
 * Creates an empty draft and attempts an attachment to it as the given user.
 */
const attachmentAttempt = async (user: string, role = 'scene') => {
  const fixture = studio();
  const draft = await fixture.tool('compose_create');
  const response = await fixture.api('compose_attach_image', { draft_id: draft.id, file: imageFile(), role }, user);

  return { fixture, response };
};

describe('Draft image attachments', () => {
  it.each(ROLES)('saves a %s attachment on the intended draft', async (role) => {
    const { attached, draft, fixture } = await attachedTo(role);
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).images[role].id).toBe(attached[role].id);
  });

  it.each(ROLES)('stores the downloaded %s bytes', async (role) => {
    const { attached, fixture } = await attachedTo(role);
    expect(storedBytes(fixture.bucket, imageKey(attached[role].id))).toStrictEqual(Option.some(fixture.images[role]));
  });

  it.each<readonly [Role, number]>([
    ['scene', 384],
    ['person', 512],
  ])('returns the saved %s image dimensions and format', async (role, height) => {
    const { attached } = await attachedTo(role);
    expect(attached[role]).toMatchObject({ height, mime: 'image/png', width: 512 });
  });

  it('assigns different asset IDs to the two reference slots', async () => {
    const draft = await studio().draftWithImages();
    expect(draft.scene.id).not.toBe(draft.person.id);
  });

  it('does not persist a temporary signed download URL', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    expect(storedText(fixture.bucket, draftKey(draft.id))).not.toContain('test-private');
  });

  it('does not persist the host’s conversation file ID', async () => {
    const fixture = studio();
    const draft = await fixture.draftWithImages();
    expect(storedText(fixture.bucket, draftKey(draft.id))).not.toContain(imageFile().file_id);
  });

  it('authorizes draft ownership before downloading an attachment', async () => {
    const { fixture, response } = await attachmentAttempt('bob');
    expect(response.status).toBe(404);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('requires authentication before downloading an attachment', async () => {
    const fixture = studio();
    const draft = await fixture.tool('compose_create');
    const result = await fixture.call('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' }, null);
    expect(result.content[0].text).toMatch(/Sign in/u);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('rejects an invalid role before downloading', async () => {
    const { fixture, response } = await attachmentAttempt('alice', 'invalid');
    expect(response.body.error).toMatch(/role/u);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it.each<readonly [string, () => Response]>([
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
    fixture.fetch.mockResolvedValue(respond());
    await fixture.api('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' });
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
    fixture.fetch.mockResolvedValue(new Response(fixture.images.scene));
    const file = { ...imageFile(), download_url: 'https://oaisdmntprdenmarkeast.blob.core.windows.net/files/photo?sig=test-private' };
    const attached = await fixture.tool('compose_attach_image', { draft_id: draft.id, file, role: 'scene' });
    expect(storedBytes(fixture.bucket, imageKey(attached.scene.id))).toStrictEqual(Option.some(fixture.images.scene));
  });
});
