import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect, Record, Schema, String } from 'effect';
import { McpSchema } from 'effect/ai';

import { CARD_THUMBNAIL, MAX_PREVIEW_SIDE } from '#src/features/drafts/model/reference-preview.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { forwardImages } from '#tests/helpers/image-forwarding.ts';
import { dimensionsOf, storedFormOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { prepared } from '#tests/helpers/reference-scenarios.ts';
import { imagePreviewPrefix } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { summaryText } from '#tests/helpers/tool-content.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * The reference tool's serialized MCP envelope, as a host receives it.
 */
const encodeWire = Schema.encodeEffect(Schema.toCodecJson(McpSchema.CallToolResult));

/**
 * The projection retained by clients that expose structured content only.
 */
const decodeProjection = Schema.decodeUnknownEffect(
  Schema.Struct({
    structuredContent: Schema.Json,
  }),
);

/**
 * Image items delivered into the final host sink, decoded into actual bytes.
 */
const decodeImages = Schema.decodeUnknownEffect(Schema.Array(McpSchema.ImageContent));

/**
 * Ordered reference slots accompanying the final host image items.
 */
const decodeSlots = Schema.decodeUnknownEffect(
  Schema.Struct({
    imageSlots: Schema.Array(Schema.String),
  }),
);

/**
 * Checks each named slot against the actual normalized scene, person or optional-reference bytes.
 */
const expectReferencePixels = Effect.fnUntraced(function* (images: ToolSuccess<'compose_read'>['imageContents'], fixture: Pick<Studio, 'images'>) {
  const expected = {
    person: fixture.images.person,
    ref_image_2: fixture.images.outfit,
    scene: fixture.images.scene,
  };

  yield* Effect.forEach(
    Record.toEntries(expected),
    Effect.fnUntraced(function* ([slot, source]) {
      const block = yield* Effect.fromOption(Record.get(images, slot));
      const bytes = yield* storedFormOf(source);

      assert.deepStrictEqual(block.data, bytes);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

layer(NodeServices.layer)('Saved reference image delivery', (it) => {
  it.effect('forwards scene, person and optional-reference pixels through a structured-only projection', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      const wire = yield* encodeWire(response);
      const projection = yield* decodeProjection(wire);
      const emitted = yield* forwardImages(projection.structuredContent, 'references');
      const images = yield* decodeImages(emitted.images);

      const summary = yield* firstOf(emitted.texts);
      const { imageSlots } = yield* decodeSlots(summary);
      const submissions = yield* fixture.submissions;

      assert.lengthOf(images, 3);
      assert.lengthOf(emitted.texts, 1);
      yield* expectReferencePixels(Record.fromEntries(Array.zip(imageSlots, images)), fixture);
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

        const read = yield* fixture.tool('compose_read', {
          draftId: draft.id,
        });

        const scene = yield* Effect.fromNullishOr(read.imageContents.scene);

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

  it.effect('binds projected image slots to their saved metadata and reference map', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(Array.sort(Record.keys(read.imageContents), String.Order), Array.sort(Record.keys(read.images), String.Order));
      yield* expectReferencePixels(read.imageContents, fixture);
    });
  });

  it.effect('forwards the same saved references from a full MCP envelope', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      const wire = yield* encodeWire(response);
      const emitted = yield* forwardImages(wire, 'references');

      assert.lengthOf(emitted.images, 3);
    });
  });

  it.effect('keeps reference bytes out of ordinary text summaries', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_read', {
        draftId: draft.id,
      });

      const text = yield* summaryText(response);

      assert.notInclude(text, '"imageContents"');
      assert.notInclude(text, '"data"');
    });
  });

  it.effect('reports unavailable references without emitting partial image sets', () => {
    return Effect.gen(function* () {
      const emitted = yield* forwardImages(
        {
          images: {
            scene: {
              id: 'saved-scene',
            },
          },
        },
        'references',
      );

      assert.lengthOf(emitted.images, 0);
      assert.deepInclude(emitted.texts, {
        reason: 'Saved reference pixels are missing. Stop preparation and automatic corrections; refresh the Studio connection.',
        referenceInspection: 'unavailable',
      });
    });
  });

  it.effect('refuses an incomplete reference set before emitting any image', () => {
    return Effect.gen(function* () {
      const emitted = yield* forwardImages(
        {
          id: 'draft',
          imageContents: {
            scene: {
              data: 'AA==',
              mimeType: 'image/jpeg',
              type: 'image',
            },
          },
          images: {
            person: {
              id: 'person',
            },
            scene: {
              id: 'scene',
            },
          },
        },
        'references',
      );

      assert.isEmpty(emitted.images);
      assert.lengthOf(emitted.texts, 1);
    });
  });

  it.effect('retains the native upload stage for a draft without saved references', () => {
    return Effect.gen(function* () {
      const emitted = yield* forwardImages(
        {
          id: 'draft',
          imageContents: {},
          images: {},
          nextStage: 'scene',
          referenceMap: [],
        },
        'references',
      );

      assert.isEmpty(emitted.images);
      assert.deepInclude(emitted.texts, {
        draftId: 'draft',
        images: {},
        imageSlots: [],
        nextStage: 'scene',
        referenceMap: [],
      });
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
      assert.isEmpty(
        Array.filter(response.content, (block) => {
          return block.type === 'image';
        }),
      );
    });
  });
});
