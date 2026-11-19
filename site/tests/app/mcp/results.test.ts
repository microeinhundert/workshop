import { describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Bytes, Effect, Schema, String } from 'effect';
import { McpSchema } from 'effect/ai';
import { expect } from 'vite-plus/test';

import { viewUrl, type WireRef } from '#tests/helpers/addresses.ts';
import { png } from '#tests/helpers/images.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-outcomes.ts';

/**
 * Encodes a tool result as the JSON the MCP endpoint sends.
 */
const encodeResult = Schema.encodeEffect(Schema.fromJsonString(Schema.toCodecJson(McpSchema.CallToolResult)));

/**
 * Size of a tool result on the wire, in JSON characters.
 */
const encodedLength = Effect.fn('encodedLength')(function* (result: McpSchema.CallToolResult) {
  const text = yield* encodeResult(result);

  return String.length(text);
});

/**
 * Multi-megabyte uncompressed result image.
 */
const largeResult = () => {
  return png({ compression: 0, height: 1024, width: 1024 });
};

/**
 * Reads the stored result from an offset to its end through successive MCP chunk calls.
 */
const readChunks = Effect.fn('readChunks')(function* (fixture: Studio, ref: WireRef, offset: number): Effect.fn.Return<readonly Uint8Array[], Effect.Error<ReturnType<Studio['tool']>>> {
  if (offset >= fixture.state.result.length) {
    return [];
  }

  const part = yield* fixture.tool('compose_result_chunk', { ...ref, offset });
  assertTrue(part.next_offset > offset, 'Recovery must advance to the next chunk');
  const rest = yield* readChunks(fixture, ref, part.next_offset);

  return [part.bytes, ...rest];
});

/**
 * Reads a large stored result back through successive MCP chunk calls.
 */
const recoverInChunks = Effect.fn('recoverInChunks')(function* (fixture: Studio, ref: WireRef) {
  const chunks = yield* readChunks(fixture, ref, 0);

  return Bytes.concat(chunks);
});

describe('Result delivery', () => {
  it.effect('reports the cached result size', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect((yield* fixture.tool('compose_result', ref)).result.size).toBe(fixture.state.result.length);
    });
  });

  it.effect('names a stored result by its wire ids and states its size in bytes', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const { structuredContent } = yield* fixture.call('compose_result', ref);
      expect(structuredContent).toMatchObject({ ...ref, result: { size_bytes: fixture.state.result.length }, status: 'Ready' });
    });
  });

  it.effect("states a result chunk's position and the result's total size in bytes", () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const { structuredContent } = yield* fixture.call('compose_result_chunk', { ...ref, offset: 0 });
      const size = fixture.state.result.length;
      expect(structuredContent).toMatchObject({ eof: true, mime: 'image/png', next_offset: size, offset: 0, total_bytes: size });
    });
  });

  it.effect('keeps an MCP polling response small for a multi-megabyte image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ result: largeResult() });
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.call('compose_poll', ref);
      const length = yield* encodedLength(response);
      expect(length).toBeLessThan(3000);
    });
  });

  it.effect('does not return inline image blocks while polling', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const result = yield* fixture.call('compose_poll', ref);
      expect(blocksOf(result, McpSchema.ImageContent)).toStrictEqual([]);
    });
  });

  it.effect('provides a resource link for a completed image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const result = yield* fixture.call('compose_result', ref);
      expect(blocksOf(result, McpSchema.ResourceLink)).not.toStrictEqual([]);
    });
  });

  it.effect('keeps a completed-image MCP response bounded', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ result: largeResult() });
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.call('compose_result', ref);
      const length = yield* encodedLength(response);
      expect(length).toBeLessThan(3000);
    });
  });

  it.effect('returns bounded chunks for a large stored result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ result: largeResult() });
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.call('compose_result_chunk', { ...ref, offset: 0 });
      const length = yield* encodedLength(response);
      expect(length).toBeLessThan(68_000);
    });
  });

  it.effect('keeps encoded chunk data out of the text summary', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const result = yield* fixture.call('compose_result_chunk', { ...ref, offset: 0 });
      const summary = yield* summaryText(result);
      expect(summary).not.toContain('"data":');
    });
  });

  it.effect('reconstructs the stored image from successive chunk offsets', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ result: largeResult() });
      const { ref } = yield* fixture.completed;
      const recovered = yield* recoverInChunks(fixture, ref);
      expect(recovered).toStrictEqual(fixture.state.result);
    });
  });

  it.effect('does not submit a generation during chunk recovery', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.call('compose_result_chunk', { ...ref, offset: 0 });
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('returns a stable Studio detail-page URL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect((yield* fixture.tool('compose_result', ref)).result.view_url).toBe(viewUrl(ref));
    });
  });

  it.effect('links the MCP result to the HTML viewer', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const result = yield* fixture.call('compose_result', ref);
      const [link] = blocksOf(result, McpSchema.ResourceLink);
      expect(link?.uri).toBe(viewUrl(ref));
    });
  });
});
