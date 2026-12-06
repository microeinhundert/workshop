import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf } from '#tests/helpers/tool-content.ts';

/**
 * The most characters the structured content of a tool that delivers photographs may take, which holds the metadata of
 * a few images and no pixels.
 */
const MAX_STRUCTURED_CHARACTERS = 16_384;

/**
 * Encodes the structured content of a result as the JSON text that crosses the wire.
 */
const encodeStructured = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Asserts that a result delivers the given number of images as image content and keeps its structured content small.
 */
const assertPixelsOnlyInContent = Effect.fnUntraced(function* (result: McpSchema.CallToolResult, images: number) {
  const structured = yield* encodeStructured(result.structuredContent);

  assert.lengthOf(blocksOf(result, McpSchema.ImageContent), images);
  assert.isBelow(structured.length, MAX_STRUCTURED_CHARACTERS);
});

describe(
  'Tools that deliver photographs',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('read saved references as image content beside a small structured result', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        fixture.replaceImage('scene', NOISY_PHOTO);
        const draft = yield* fixture.draftWithImages;

        const result = yield* fixture.call('compose_read', {
          draftId: draft.id,
        });

        yield* assertPixelsOnlyInContent(result, Array.length(draft.referenceMap));
      });
    });

    it.effect('inspect a generated photograph as image content beside a small structured result', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio({
          result: NOISY_PHOTO,
        });

        const { ref } = yield* fixture.completed;

        const result = yield* fixture.call('compose_inspect_image', ref);

        yield* assertPixelsOnlyInContent(result, 1);
      });
    });

    it.live('inspect snapshot previews as image content beside a small structured result', () => {
      return Effect.gen(function* () {
        const fixture = yield* snapshotToolStudio({
          details: [detailUnder(1, 'cc-by'), detailUnder(2, 'cc-by')],
          search: () => {
            return lastPage([]);
          },
        });

        const result = yield* fixture.call('snapshot_inspect', {
          ids: ['commons:1', 'commons:2'],
        });

        yield* assertPixelsOnlyInContent(result, 2);
      });
    });
  },
);
