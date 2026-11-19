import { describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Bytes, Effect, Result, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { expect } from 'vite-plus/test';

import { generationPath, viewUrl, type WireRef } from './helpers/addresses.ts';
import { png } from './helpers/images.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { responseBytes, responseText } from './helpers/transport.ts';
import { encodeJson, type WireValue } from './helpers/wire.ts';

/**
 * One block of MCP tool content.
 */
interface ContentBlock {
  readonly type: string;
  readonly uri?: string;
}

/**
 * Routes that expose a generation's image privately.
 */
const PRIVATE_ROUTES = ['results', 'image'];

/**
 * Size of a tool response on the wire, in JSON characters.
 */
const encodedLength = Effect.fn('encodedLength')(function* (response: WireValue) {
  const text = yield* encodeJson(response);

  return String.length(text);
});

/**
 * Multi-megabyte uncompressed result image.
 */
const largeResult = () => {
  return png({ compression: 0, height: 1024, width: 1024 });
};

/**
 * Content blocks of one type.
 */
const blocksOf = (content: readonly ContentBlock[], type: string) => {
  return Array.filter(content, (block) => {
    return block.type === type;
  });
};

/**
 * Completes a generation and opens one of its pages as the given user.
 */
const completedPage = Effect.fn('completedPage')(function* (route: string, user?: null | string) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;

  return yield* fixture.get(generationPath(route, ref), { user });
});

/**
 * Reads the stored result from an offset to its end through successive MCP chunk calls.
 */
const readChunks = Effect.fn('readChunks')(function* (fixture: Studio, ref: WireRef, offset: number): Effect.fn.Return<readonly Uint8Array[], Effect.Error<ReturnType<Studio['call']>>> {
  if (offset >= fixture.state.result.length) {
    return [];
  }

  const part = (yield* fixture.call('compose_result_chunk', { ...ref, offset })).structuredContent;
  assertTrue(part.next_offset > offset, 'Recovery must advance to the next chunk');
  const rest = yield* readChunks(fixture, ref, part.next_offset);

  return [Result.getOrThrow(Base64.decode(part.data)), ...rest];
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
      expect((yield* fixture.tool('compose_result', ref)).result.size_bytes).toBe(fixture.state.result.length);
    });
  });

  it.effect('keeps image bytes out of polling descriptors', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect((yield* fixture.tool('compose_poll', ref)).result).not.toHaveProperty('data');
    });
  });

  it.effect('keeps an HTTP polling response small for a multi-megabyte image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({ result: largeResult() });
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.tool('compose_poll', ref);
      const length = yield* encodedLength(response);
      expect(length).toBeLessThan(1000);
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
      expect(blocksOf((yield* fixture.call('compose_poll', ref)).content, 'image')).toStrictEqual([]);
    });
  });

  it.effect('provides a resource link for a completed image', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect(blocksOf((yield* fixture.call('compose_result', ref)).content, 'resource_link')).not.toStrictEqual([]);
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
      expect((yield* fixture.call('compose_result_chunk', { ...ref, offset: 0 })).content[0].text).not.toContain('"data":');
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

  it.effect('rejects negative chunk offsets', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      expect((yield* fixture.toolError('compose_result_chunk', { ...ref, offset: -1 })).message).toMatch(/offset/u);
    });
  });

  it.effect('streams the stored bytes to the signed-in owner', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref));
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(fixture.state.result);
    });
  });

  it.effect('denies image downloads to a different user', () => {
    return Effect.gen(function* () {
      expect((yield* completedPage('download', 'bob')).status).toBe(404);
    });
  });
});

describe('Private Studio result viewer', () => {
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
      const [link] = blocksOf((yield* fixture.call('compose_result', ref)).content, 'resource_link');
      expect(link?.uri).toBe(viewUrl(ref));
    });
  });

  it.effect('serves the result page as HTML', () => {
    return Effect.gen(function* () {
      expect((yield* completedPage('results')).headers.get('content-type')).toBe('text/html; charset=UTF-8');
    });
  });

  it.effect('shows an inline preview for the selected generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('results', ref));
      const html = yield* responseText(response);
      expect(html).toContain(`src="${generationPath('image', ref)}?view=detail&amp;width=960"`);
    });
  });

  it.effect('offers a separate file download on the detail page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('results', ref));
      const html = yield* responseText(response);
      expect(html).toContain(`href="${generationPath('download', ref)}"`);
    });
  });

  it.effect('keeps signed provider URLs out of the HTML', () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('results');
      const html = yield* responseText(response);
      expect(html).not.toMatch(/delivery\.bfl|signature=|fetch_url/u);
    });
  });

  it.effect('prevents caching private detail pages', () => {
    return Effect.gen(function* () {
      expect((yield* completedPage('results')).headers.get('cache-control')).toBe('private, no-store');
    });
  });

  it.effect('streams preview images inline', () => {
    return Effect.gen(function* () {
      expect((yield* completedPage('image')).headers.get('content-disposition')).toMatch(/^inline;/u);
    });
  });

  it.effect('keeps explicit file downloads as attachments', () => {
    return Effect.gen(function* () {
      expect((yield* completedPage('download')).headers.get('content-disposition')).toMatch(/^attachment;/u);
    });
  });

  it.effect.each(PRIVATE_ROUTES)('denies another user access to /%s', (route) => {
    return Effect.gen(function* () {
      expect((yield* completedPage(route, 'bob')).status).toBe(404);
    });
  });

  it.effect.each(PRIVATE_ROUTES)('requires sign-in for /%s', (route) => {
    return Effect.gen(function* () {
      expect((yield* completedPage(route, null)).status).toBe(401);
    });
  });

  it.effect('rejects a detail page for an unfinished generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      expect((yield* fixture.get(generationPath('results', ref))).status).toBe(409);
    });
  });

  it.effect('does not contact BFL when opening a stored result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      fixture.fetch.mockClear();
      yield* fixture.get(generationPath('results', ref));
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });
});
