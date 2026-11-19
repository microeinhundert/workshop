import { describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { expect } from 'vite-plus/test';

import { storedBytes, storedText } from '#tests/helpers/bucket.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { png } from '#tests/helpers/images.ts';
import { draftKey, imageKey } from '#tests/helpers/storage-keys.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Required reference slot of a draft.
 */
type Role = 'person' | 'scene';

/**
 * Both required reference slots.
 */
const ROLES: readonly Role[] = ['scene', 'person'];

/**
 * Creates an empty draft and attaches the fixture image of one role, returning the saved image.
 */
const attachedTo = Effect.fn('attachedTo')(function* (role: Role) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  const attached = yield* fixture.attach(draft.id, role);
  const image = yield* Effect.fromNullishOr(attached[role]);

  return { draft, fixture, image };
});

/**
 * Creates an empty draft and attempts an attachment to it as the given user.
 */
const attachmentAttempt = Effect.fn('attachmentAttempt')(function* (user: string, role: string) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  const failure = yield* fixture.toolError('compose_attach_image', { draft_id: draft.id, file: imageFile(), role }, user);

  return { failure, fixture };
});

describe('Draft image attachments', () => {
  it.effect.each(ROLES)('saves a %s attachment on the intended draft', (role) => {
    return Effect.gen(function* () {
      const { draft, fixture, image } = yield* attachedTo(role);
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).images[role]?.id).toBe(image.id);
    });
  });

  it.effect.each(ROLES)('stores the downloaded %s bytes', (role) => {
    return Effect.gen(function* () {
      const { fixture, image } = yield* attachedTo(role);
      expect(storedBytes(fixture.bucket, imageKey(image.id))).toStrictEqual(Option.some(fixture.images[role]));
    });
  });

  it.effect.each<readonly [Role, number]>([
    ['scene', 384],
    ['person', 512],
  ])('returns the saved %s image dimensions and format', ([role, height]) => {
    return Effect.gen(function* () {
      const { image } = yield* attachedTo(role);
      expect([image.height, image.mime, image.width]).toStrictEqual([height, 'image/png', 512]);
    });
  });

  it.effect('assigns different asset IDs to the two reference slots', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      expect(draft.scene?.id).not.toBe(draft.person?.id);
    });
  });

  it.effect('does not persist a temporary signed download URL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      expect(storedText(fixture.bucket, draftKey(draft.id))).not.toContain('test-private');
    });
  });

  it.effect('does not persist the host’s conversation file ID', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      expect(storedText(fixture.bucket, draftKey(draft.id))).not.toContain(imageFile().file_id);
    });
  });

  it.effect('authorizes draft ownership before downloading an attachment', () => {
    return Effect.gen(function* () {
      const { failure, fixture } = yield* attachmentAttempt('bob', 'scene');
      expect(failure.message).toBe('Composition not found');
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('requires authentication before downloading an attachment', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      const failure = yield* fixture.toolError('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' }, null);
      expect(failure.message).toMatch(/Sign in/u);
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('rejects an invalid role before downloading', () => {
    return Effect.gen(function* () {
      const { failure, fixture } = yield* attachmentAttempt('alice', 'invalid');
      expect(failure.message).toMatch(/role/u);
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect.each<readonly [string, () => Response]>([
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
  ])('preserves existing references after %s', ([, respond]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      fixture.fetch.mockResolvedValue(respond());
      yield* fixture.call('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' });
      const read = yield* fixture.tool('compose_read', { draft_id: draft.id });
      expect({ person: read.person, scene: read.scene }).toStrictEqual({ person: draft.person, scene: draft.scene });
    });
  });

  it.effect('does not call BFL while attaching references', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.draftWithImages;
      expect(fixture.requests('bfl.ai')).toHaveLength(0);
    });
  });
});
