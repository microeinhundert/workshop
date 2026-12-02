import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { encodeJson } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Effect, Function } from 'effect';

import type { DraftCardRole } from '#src/features/drafts/model/draft-card.ts';
import { storedBytes } from '#tests/helpers/bucket.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import { imageKey } from '#tests/helpers/storage-keys.ts';
import { storedDraftEncoded } from '#tests/helpers/stored-records.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Both required reference slots, as table rows.
 */
const ROLES: readonly {
  readonly role: DraftCardRole;
}[] = [
  {
    role: 'scene',
  },
  {
    role: 'person',
  },
];

/**
 * Creates an empty draft and attaches the fixture image of one role, returning the saved image.
 */
const attachedTo = Effect.fn('attachedTo')(function* (role: DraftCardRole) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');
  const attached = yield* fixture.attach(draft.id, role);
  const image = yield* Effect.fromNullishOr(attached[role]);

  return {
    draft,
    fixture,
    image,
  };
});

/**
 * Creates an empty draft and attempts a scene attachment to it as the given user, or signed out.
 */
const attachmentAttempt = Effect.fn('attachmentAttempt')(function* (user: null | string, role: string) {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');

  const failure = yield* fixture.toolError(
    'compose_attach_image',
    {
      draftId: draft.id,
      file: imageFile(),
      role,
    },
    user,
  );

  return {
    failure,
    fixture,
  };
});

/**
 * Draft with both required images attached.
 */
const draftWithImages = Effect.gen(function* () {
  const fixture = yield* studio();
  const draft = yield* fixture.draftWithImages;

  return {
    draft,
    fixture,
  };
});

describe('Draft image attachments', () => {
  it.effect.each(ROLES)('saves a $role attachment on the intended draft', ({ role }) => {
    return Effect.gen(function* () {
      const { draft, fixture, image } = yield* attachedTo(role);

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.strictEqual(read.images[role]?.id, image.id);
    });
  });

  it.effect.each(ROLES)('stores the downloaded $role bytes', ({ role }) => {
    return Effect.gen(function* () {
      const { fixture, image } = yield* attachedTo(role);

      const stored = yield* storedFormOf(fixture.images[role]);

      assertSome(storedBytes(fixture.bucket, imageKey(image.id)), stored);
    });
  });

  it.effect.each<{
    readonly height: number;
    readonly role: DraftCardRole;
  }>([
    {
      height: 384,
      role: 'scene',
    },
    {
      height: 512,
      role: 'person',
    },
  ])('returns the saved $role image dimensions and format', ({ height, role }) => {
    return Effect.gen(function* () {
      const { image } = yield* attachedTo(role);

      assert.deepStrictEqual([image.height, image.mime, image.width], [height, 'image/jpeg', 512]);
    });
  });

  it.effect('assigns different asset IDs to the two reference slots', () => {
    return Effect.gen(function* () {
      const { draft } = yield* draftWithImages;

      assert.notStrictEqual(draft.scene?.id, draft.person?.id);
    });
  });

  it.effect('does not persist a temporary signed download URL', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftWithImages;

      const stored = yield* storedDraftEncoded(fixture, draft.id);
      const json = yield* encodeJson(stored);

      assert.notInclude(json, 'test-private');
    });
  });

  it.effect('does not persist the host’s conversation file ID', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftWithImages;

      const stored = yield* storedDraftEncoded(fixture, draft.id);
      const json = yield* encodeJson(stored);

      assert.notInclude(json, imageFile().file_id);
    });
  });

  it.effect('authorizes draft ownership before downloading an attachment', () => {
    return Effect.gen(function* () {
      const { failure, fixture } = yield* attachmentAttempt('bob', 'scene');

      assert.strictEqual(failure.message, 'Composition not found');
      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('requires authentication before downloading an attachment', () => {
    return Effect.gen(function* () {
      const { failure, fixture } = yield* attachmentAttempt(null, 'scene');

      assert.match(failure.message, /Sign in/u);
      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('rejects a draft id that is not an identifier before downloading an attachment', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const failure = yield* fixture.toolError('compose_attach_image', {
        draftId: '../other',
        file: imageFile(),
        role: 'scene',
      });

      assert.match(failure.message, /draftId/u);
      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('rejects an invalid role before downloading', () => {
    return Effect.gen(function* () {
      const { failure, fixture } = yield* attachmentAttempt('alice', 'invalid');

      assert.match(failure.message, /role/u);
      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect.each<{
    readonly label: string;
    readonly respond: () => Response;
  }>([
    {
      label: 'an inaccessible file',
      respond: () => {
        return new Response(null, {
          status: 403,
        });
      },
    },
    {
      label: 'invalid dimensions',
      respond: () => {
        return new Response(
          png({
            width: 100,
          }),
        );
      },
    },
    {
      label: 'invalid image content',
      respond: () => {
        return new Response('<html>Not an image</html>');
      },
    },
  ])('preserves existing references after $label', ({ respond }) => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftWithImages;
      answerAlways(fixture.fetch, Function.constant(Promise.resolve(respond())));

      yield* fixture.call('compose_attach_image', {
        draftId: draft.id,
        file: imageFile(),
        role: 'scene',
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(
        {
          person: read.person,
          scene: read.scene,
        },
        {
          person: draft.person,
          scene: draft.scene,
        },
      );
    });
  });

  it.effect('does not call BFL while attaching references', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* draftWithImages;

      assert.lengthOf(fixture.requests('bfl.ai'), 0);
    });
  });
});
