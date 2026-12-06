import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Effect } from 'effect';
import { McpSchema } from 'effect/ai';

import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { metadataOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';
import { decodeToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Supported inspection widths and their expected maximum image width for the fixture's original.
 */
const WIDTHS = [
  {
    expected: 960,
    mime: 'image/jpeg',
    width: 960,
  },
  {
    expected: 1600,
    mime: 'image/jpeg',
    width: 1600,
  },
  {
    expected: 1920,
    mime: 'image/png',
    width: 2048,
  },
];

describe(
  'Agent-facing image delivery',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect.each(WIDTHS)('delivers real pixels as image content, described by metadata, at width $width', ({ expected, mime, width }) => {
      return Effect.gen(function* () {
        const fixture = yield* studio({
          result: png({
            height: 960,
            width: 1920,
          }),
        });

        const { ref } = yield* fixture.completed;

        const response = yield* fixture.call('compose_inspect_image', {
          ...ref,
          width,
        });

        const image = yield* firstOf(blocksOf(response, McpSchema.ImageContent));
        const metadata = yield* metadataOf(image.data);
        const described = yield* decodeToolSuccess('compose_inspect_image', response);
        const submissions = yield* fixture.submissions;

        assert.strictEqual(metadata.width, expected);
        assert.strictEqual(image.mimeType, mime);
        assert.deepStrictEqual(described, {
          ...ref,
          mime,
          previewWidth: width,
          size: image.data.length,
        });
        assert.lengthOf(submissions, 1);
      });
    });

    it.effect('delivers the saved image as the image content of the result', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_inspect_image', ref);

        const image = yield* firstOf(blocksOf(response, McpSchema.ImageContent));
        assert.deepStrictEqual(image.data, fixture.state.result);
      });
    });

    it.effect('keeps image bytes out of the ordinary text response', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_inspect_image', ref);

        const text = yield* summaryText(response);
        assert.notInclude(text, '"image"');
        assert.notInclude(text, '"data"');
        assert.isBelow(text.length, 1000);
      });
    });
  },
);
