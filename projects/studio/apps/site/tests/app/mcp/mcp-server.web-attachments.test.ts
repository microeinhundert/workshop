import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';
import { attachmentFailureOf } from '#tests/helpers/tool-content.ts';

/**
 * Public web image URL the tests attach.
 */
const IMAGE_URL = 'https://images.example.com/scene.png';

/**
 * Creates an empty draft on a network that serves a PNG for every request, and returns the fixture and the draft.
 */
const draftOnImageHost = Effect.gen(function* () {
  const fixture = yield* studio();
  const draft = yield* fixture.tool('compose_create');

  answerAlways(fixture.fetch, Function.constant(Promise.resolve(new Response(png()))));

  return {
    draft,
    fixture,
  };
});

describe('Web image attachments', () => {
  it.effect('attaches a public web image as the scene', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftOnImageHost;

      const attached = yield* fixture.tool('compose_attach_image_url', {
        draftId: draft.id,
        imageUrl: IMAGE_URL,
        role: 'scene',
      });

      assert.strictEqual(attached.scene?.mime, 'image/jpeg');
    });
  });

  it.effect('attaches a public web image as a named reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftOnImageHost;

      const attached = yield* fixture.tool('compose_attach_image_url', {
        draftId: draft.id,
        imageUrl: IMAGE_URL,
        purpose: 'Use the coat cut, color and fabric',
        referenceKey: 'outfit',
        role: 'reference',
      });

      const keys = Array.map(attached.referenceMap, ({ key }) => {
        return key;
      });

      assert.include(keys, 'outfit');
    });
  });

  it.effect('reports a refused URL with its attachment code', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* draftOnImageHost;

      const response = yield* fixture.call('compose_attach_image_url', {
        draftId: draft.id,
        imageUrl: 'https://localhost/scene.png',
        role: 'scene',
      });

      const failure = yield* attachmentFailureOf(response);

      assert.strictEqual(failure.code, 'ATTACHMENT_URL_UNSUPPORTED');
    });
  });
});
