import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Effect, MutableRef, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { MAX_INSPECTION_BYTES } from '#src/features/results/model/inspection-image.ts';
import { removeStored, storeObject } from '#tests/helpers/bucket.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { editArguments } from '#tests/helpers/follow-up-edits.ts';
import { metadataOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';
import { toolContract } from '#tests/helpers/tool-contracts.ts';

/**
 * Reads the single inspection image block, failing loudly if no pixels are delivered.
 */
const imageOf = (result: McpSchema.CallToolResult) => {
  return firstOf(blocksOf(result, McpSchema.ImageContent));
};

describe(
  'Generated image inspection',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('returns decodable pixels of the saved generated image', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_inspect_image', ref);

        const image = yield* imageOf(response);
        assert.deepStrictEqual(image.data, fixture.state.result);
        assert.strictEqual(image.mimeType, 'image/png');
        const metadata = yield* metadataOf(image.data);
        assert.strictEqual(metadata.width, 640);
      });
    });

    it.effect('preserves structured metadata and keeps pixels out of text summaries', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_inspect_image', ref);

        const inspected = yield* fixture.tool('compose_inspect_image', ref);
        assert.deepStrictEqual(Struct.omit(inspected, ['image']), {
          ...ref,
          mime: 'image/png',
          previewWidth: 960,
          size: fixture.state.result.length,
        });
        const summary = yield* summaryText(response);
        assert.notInclude(summary, '"data"');
      });
    });

    it.effect('renders the whole frame within the selected width', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio({
          result: png({
            height: 960,
            width: 1920,
          }),
        });

        const { ref } = yield* fixture.completed;

        const response = yield* fixture.call('compose_inspect_image', ref);

        const image = yield* imageOf(response);
        const metadata = yield* metadataOf(image.data);
        assert.deepStrictEqual(Struct.pick(metadata, ['width', 'height']), {
          height: 480,
          width: 960,
        });
        assert.isAtMost(image.data.length, MAX_INSPECTION_BYTES);
      });
    });

    it.effect('supports a larger preview for fine visual details', () => {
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
          width: 1600,
        });

        const image = yield* imageOf(response);
        const metadata = yield* metadataOf(image.data);
        assert.strictEqual(metadata.width, 1600);
      });
    });

    it.effect('requires a signed-in owner and returns no pixels on denied calls', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const anonymous = yield* fixture.call('compose_inspect_image', ref, null);
        const otherUser = yield* fixture.call('compose_inspect_image', ref, 'bob');

        assert.isTrue(anonymous.isError);
        assert.isTrue(otherUser.isError);
        assert.deepStrictEqual(blocksOf(anonymous, McpSchema.ImageContent), []);
        assert.deepStrictEqual(blocksOf(otherUser, McpSchema.ImageContent), []);
      });
    });

    it.effect('rejects unfinished generations', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const { ref } = yield* fixture.submitted;

        const response = yield* fixture.call('compose_inspect_image', ref);

        assert.isTrue(response.isError);
        assert.deepStrictEqual(blocksOf(response, McpSchema.ImageContent), []);
      });
    });

    it.effect('rejects a deleted generation even after its preview was cached', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;
        yield* fixture.tool('compose_inspect_image', ref);
        yield* fixture.tool('compose_delete_generation', ref);

        const response = yield* fixture.call('compose_inspect_image', ref);

        assert.isTrue(response.isError);
        assert.deepStrictEqual(blocksOf(response, McpSchema.ImageContent), []);
      });
    });

    it.effect('rejects missing originals', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;
        yield* removeStored(fixture.bucket, resultKey(ref));

        const response = yield* fixture.call('compose_inspect_image', ref);

        assert.isTrue(response.isError);
        assert.deepStrictEqual(blocksOf(response, McpSchema.ImageContent), []);
      });
    });

    it.effect('refuses an oversized cached preview', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;
        yield* storeObject(fixture.bucket, `${previewPrefix(ref)}v1/detail-960`, new Uint8Array(MAX_INSPECTION_BYTES + 1));

        const response = yield* fixture.call('compose_inspect_image', ref);

        assert.isTrue(response.isError);
        assert.deepStrictEqual(blocksOf(response, McpSchema.ImageContent), []);
      });
    });

    it.effect('publishes inspection as read-only with closed inputs', () => {
      return Effect.gen(function* () {
        const contract = yield* Effect.flatMap(toolContract('compose_inspect_image'), Effect.fromOption);

        assert.isTrue(contract.annotations?.readOnlyHint);
        assert.isFalse(contract.annotations?.openWorldHint);
        assert.isFalse(contract.inputSchema.additionalProperties);
        assert.deepStrictEqual(contract.inputSchema.required, ['draftId', 'requestId']);
      });
    });

    it.effect('rejects arbitrary image URLs and unsupported widths', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const url = yield* fixture.toolError('compose_inspect_image', {
          ...ref,
          url: 'https://example.com/private.png',
        });

        const width = yield* fixture.toolError('compose_inspect_image', {
          ...ref,
          width: 999_999,
        });

        assert.isNotEmpty(url.message);
        assert.isNotEmpty(width.message);
      });
    });

    it.effect('inspects an authorized targeted revision while retaining the original', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;
        yield* fixture.tool('compose_result', ref);
        yield* fixture.call('compose_inspect_image', ref);
        const child = yield* fixture.tool('compose_edit', editArguments(ref));
        const initialSubmissions = yield* fixture.submissions;
        assert.lengthOf(initialSubmissions, 1);
        yield* fixture.tool('compose_update', {
          boxes: layout(),
          draftId: child.id,
          prompt: `${CAPTION} Her loose hair reaches her knees.`,
        });

        const revision = {
          draftId: child.id,
          requestId: 'targeted-revision',
        };

        yield* fixture.tool('compose_generate', revision);
        yield* fixture.tool('compose_generate', revision);
        MutableRef.set(fixture.state.ready, true);
        yield* fixture.tool('compose_poll', revision);

        const inspected = yield* fixture.call('compose_inspect_image', revision);
        const original = yield* fixture.tool('compose_result', ref);

        assert.lengthOf(blocksOf(inspected, McpSchema.ImageContent), 1);
        assert.strictEqual(original.status, 'Ready');
        const submissions = yield* fixture.submissions;
        assert.lengthOf(submissions, 2);
      });
    });
  },
);
