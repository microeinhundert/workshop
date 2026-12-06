import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Effect, String, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { viewUrl } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { encodeResult } from '#tests/helpers/encoded-result.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf } from '#tests/helpers/tool-content.ts';

/**
 * Most JSON characters a polling or completed-image response may take on the wire.
 */
const BOUNDED_RESPONSE = 3000;

/**
 * Size of what a tool result tells the model on the wire, in JSON characters: its content and structured content,
 * without the `_meta` that only the widget receives.
 */
const encodedLength = Effect.fn('encodedLength')(function* (result: McpSchema.CallToolResult) {
  const text = yield* encodeResult(
    McpSchema.CallToolResult.make({
      content: result.content,
      structuredContent: result.structuredContent,
    }),
  );

  return String.length(text);
});

/**
 * A completed generation whose stored result is a multi-megabyte uncompressed image.
 */
const completedLargeResult = Effect.gen(function* () {
  const fixture = yield* studio({
    result: png({
      compression: 0,
      height: 1024,
      width: 1024,
    }),
  });

  const { ref } = yield* fixture.completed;

  return {
    fixture,
    ref,
  };
});

describe(
  'Result delivery',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('reports the cached result size', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const stored = yield* fixture.tool('compose_result', ref);

        assert.strictEqual(stored.result.size, fixture.state.result.length);
      });
    });

    it.effect('names a stored result by its ids and states its size in bytes', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const stored = yield* fixture.tool('compose_result', ref);

        assert.deepStrictEqual(
          {
            ...Struct.pick(stored, ['draftId', 'requestId', 'status']),
            size: stored.result.size,
          },
          {
            ...ref,
            size: fixture.state.result.length,
            status: 'Ready',
          },
        );
      });
    });

    it.effect('keeps an MCP polling response small for a multi-megabyte image', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedLargeResult;

        const response = yield* fixture.call('compose_poll', ref);

        const length = yield* encodedLength(response);
        assert.isBelow(length, BOUNDED_RESPONSE);
      });
    });

    it.effect('does not return inline image blocks while polling', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_poll', ref);

        assert.deepStrictEqual(blocksOf(response, McpSchema.ImageContent), []);
      });
    });

    it.effect('provides a resource link for a completed image', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_result', ref);

        assert.isNotEmpty(blocksOf(response, McpSchema.ResourceLink));
      });
    });

    it.effect('keeps a completed-image MCP response bounded', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedLargeResult;

        const response = yield* fixture.call('compose_result', ref);

        const length = yield* encodedLength(response);
        assert.isBelow(length, BOUNDED_RESPONSE);
      });
    });

    it.effect('returns a stable Studio detail-page URL', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const stored = yield* fixture.tool('compose_result', ref);

        assert.strictEqual(stored.result.viewUrl, viewUrl(ref));
      });
    });

    it.effect('links the MCP result to the HTML viewer', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_result', ref);

        const [link] = blocksOf(response, McpSchema.ResourceLink);
        assert.strictEqual(link?.uri, viewUrl(ref));
      });
    });
  },
);
