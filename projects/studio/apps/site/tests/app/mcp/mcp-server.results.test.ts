import { assert, describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Bytes, Effect, type Schema, String, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { viewUrl, type WireRef } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { encodeResult } from '#tests/helpers/encoded-result.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';

/**
 * Most JSON characters a polling or completed-image response may take on the wire.
 */
const BOUNDED_RESPONSE = 3000;

/**
 * Most JSON characters a result chunk response may take on the wire.
 */
const BOUNDED_CHUNK = 68_000;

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

/**
 * Reads the stored result from an offset to its end through successive MCP chunk calls.
 */
const readChunks = Effect.fn('readChunks')(function* (fixture: Studio, ref: WireRef, offset: number): Effect.fn.Return<readonly Uint8Array[], Schema.SchemaError> {
  if (offset >= fixture.state.result.length) {
    return [];
  }

  const part = yield* fixture.tool('compose_result_chunk', {
    ...ref,
    offset,
  });

  assertTrue(part.nextOffset > offset, 'Recovery must advance to the next chunk');
  const rest = yield* readChunks(fixture, ref, part.nextOffset);

  return [part.data, ...rest];
});

/**
 * Reads a large stored result back through successive MCP chunk calls.
 */
const recoverInChunks = Effect.fn('recoverInChunks')(function* (fixture: Studio, ref: WireRef) {
  const chunks = yield* readChunks(fixture, ref, 0);

  return Bytes.concat(chunks);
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

    it.effect("states a result chunk's position and the result's total size in bytes", () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;
        const size = fixture.state.result.length;

        const chunk = yield* fixture.tool('compose_result_chunk', {
          ...ref,
          offset: 0,
        });

        assert.deepStrictEqual(Struct.pick(chunk, ['eof', 'mime', 'nextOffset', 'offset', 'size']), {
          eof: true,
          mime: 'image/png',
          nextOffset: size,
          offset: 0,
          size,
        });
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

    it.effect('returns bounded chunks for a large stored result', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedLargeResult;

        const response = yield* fixture.call('compose_result_chunk', {
          ...ref,
          offset: 0,
        });

        const length = yield* encodedLength(response);
        assert.isBelow(length, BOUNDED_CHUNK);
      });
    });

    it.effect('keeps encoded chunk data out of the text summary', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        const response = yield* fixture.call('compose_result_chunk', {
          ...ref,
          offset: 0,
        });

        const summary = yield* summaryText(response);
        assert.notInclude(summary, '"data":');
      });
    });

    it.effect('reconstructs the stored image from successive chunk offsets', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedLargeResult;

        const recovered = yield* recoverInChunks(fixture, ref);

        assert.deepStrictEqual(recovered, fixture.state.result);
      });
    });

    it.effect('does not submit a generation during chunk recovery', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedGeneration;

        yield* fixture.call('compose_result_chunk', {
          ...ref,
          offset: 0,
        });

        const submissions = yield* fixture.submissions;
        assert.lengthOf(submissions, 1);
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
