import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, Predicate, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { InspectionSummarySchema } from '#src/features/results/model/inspection-image.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { forwardImages } from '#tests/helpers/image-forwarding.ts';
import { metadataOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { summaryText } from '#tests/helpers/tool-content.ts';

/**
 * Encodes the actual MCP envelope exactly as it crosses the server transport boundary.
 */
const encodeWireResult = Schema.encodeEffect(Schema.toCodecJson(McpSchema.CallToolResult));

/**
 * Reads the JSON projection exposed by the code-mode connector.
 */
const decodeProjection = Schema.decodeUnknownEffect(
  Schema.Struct({
    structuredContent: Schema.Json,
  }),
);

/**
 * Reads a delivery failure from the final text sink.
 */
const decodeUnavailable = Schema.decodeUnknownEffect(
  Schema.Struct({
    reason: Schema.String,
    visualInspection: Schema.Literal('unavailable'),
  }),
);

/**
 * Decodes the final image sink items, not the server's native content array.
 */
const decodeImages = Schema.decodeUnknownEffect(Schema.Array(McpSchema.ImageContent));

/**
 * Decodes the final metadata summaries and strips nothing from the image sink.
 */
const decodeSummaries = Schema.decodeUnknownEffect(Schema.Array(InspectionSummarySchema), {
  onExcessProperty: 'error',
});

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
    layer(NodeServices.layer)((it) => {
      it.effect.each(WIDTHS)('emits real pixels after structured-only projection at width $width', ({ expected, mime, width }) => {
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

          const wire = yield* encodeWireResult(response);

          const projection = yield* decodeProjection(wire);
          const emitted = yield* forwardImages(projection.structuredContent);

          const [image] = yield* decodeImages(emitted.images);
          const [summary] = yield* decodeSummaries(emitted.texts);
          assert.isDefined(image);

          if (Predicate.isNotUndefined(image)) {
            const metadata = yield* metadataOf(image.data);
            assert.strictEqual(metadata.width, expected);
            assert.strictEqual(image.mimeType, mime);
          }

          assert.strictEqual(summary?.previewWidth, width);
          assert.deepStrictEqual(summary, {
            ...ref,
            mime: image?.mimeType,
            previewWidth: width,
            size: image?.data.length,
          });
          const submissions = yield* fixture.submissions;
          assert.lengthOf(submissions, 1);
        });
      });

      it.effect('emits the saved image from a full MCP envelope', () => {
        return Effect.gen(function* () {
          const { fixture, ref } = yield* completedGeneration;
          const response = yield* fixture.call('compose_inspect_image', ref);
          const wire = yield* encodeWireResult(response);

          const emitted = yield* forwardImages(wire);

          const [image] = yield* decodeImages(emitted.images);
          assert.deepStrictEqual(image?.data, fixture.state.result);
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

      it.effect('reports metadata-only delivery as unavailable and emits no image', () => {
        return Effect.gen(function* () {
          const emitted = yield* forwardImages({
            mime: 'image/jpeg',
            previewWidth: 960,
            size: 425_790,
          });

          assert.lengthOf(emitted.images, 0);
          assert.lengthOf(emitted.texts, 1);
          const warning = yield* decodeUnavailable(emitted.texts[0]);
          assert.strictEqual(warning.visualInspection, 'unavailable');
        });
      });
    });
  },
);
