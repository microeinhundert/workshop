import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect, Record, String } from 'effect';
import { McpSchema } from 'effect/ai';

import { CARD_THUMBNAIL, MAX_PREVIEW_SIDE } from '#src/features/drafts/model/reference-preview.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { dimensionsOf, storedFormOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { prepared } from '#tests/helpers/reference-scenarios.ts';
import { imagePreviewPrefix } from '#tests/helpers/storage-keys.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';
import { decodeToolSuccess } from '#tests/helpers/tool-success.ts';

layer(NodeServices.layer)('Saved reference image delivery', (it) => {
  it.effect('delivers scene, person and optional-reference pixels as image content in the order of the images keys', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      const described = yield* decodeToolSuccess('compose_read', response);
      const blocks = blocksOf(response, McpSchema.ImageContent);
      const submissions = yield* fixture.submissions;

      const expected = yield* Effect.forEach(
        [fixture.images.scene, fixture.images.person, fixture.images.outfit],
        (source) => {
          return storedFormOf(source);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Record.keys(described.images), ['scene', 'person', 'ref_image_2']);
      assert.deepStrictEqual(
        Array.map(blocks, (block) => {
          return block.data;
        }),
        expected,
      );
      assert.lengthOf(submissions, 0);
    });
  });

  it.effect(
    'delivers a large saved reference as a bounded preview and reports its stored dimensions',
    () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        fixture.replaceImage('scene', NOISY_PHOTO);
        const draft = yield* fixture.draftWithImages;

        const response = yield* fixture.call('compose_read', {
          draftId: draft.id,
        });

        const read = yield* decodeToolSuccess('compose_read', response);
        const scene = yield* firstOf(blocksOf(response, McpSchema.ImageContent));

        assert.deepStrictEqual(dimensionsOf(scene.data), [MAX_PREVIEW_SIDE, MAX_PREVIEW_SIDE]);
        assert.deepStrictEqual([read.images.scene?.width, read.images.scene?.height], [1700, 1700]);
      });
    },
    IMAGE_WORK_TIMEOUT,
  );

  it.effect('caches the preview and the card thumbnail of each saved reference beside its image', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      const scene = yield* Effect.fromNullishOr(read.images.scene);

      const prefix = imagePreviewPrefix(scene.id);

      assert.sameMembers(keysUnder(fixture.bucket, prefix), [`${prefix}v1/agent-${MAX_PREVIEW_SIDE}`, String.concat(prefix, CARD_THUMBNAIL.key)]);
    });
  });

  it.effect('keeps reference bytes out of the text summary', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      const text = yield* summaryText(response);

      assert.notInclude(text, '"data"');
    });
  });

  it.effect('returns no reference pixels for another user', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call(
        'compose_read',
        {
          draftId: draft.id,
        },
        'bob',
      );

      assert.isTrue(response.isError);
      assert.deepStrictEqual(response.structuredContent, undefined);
      assert.isEmpty(blocksOf(response, McpSchema.ImageContent));
    });
  });
});
