import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, ORIGIN } from '#tests/helpers/addresses.ts';
import { responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Routes that expose a generation's image privately.
 */
const PRIVATE_ROUTES = ['results', 'image', 'download'];

/**
 * Completes a generation and opens one of its pages as the given user.
 */
const completedPage = Effect.fn('completedPage')(function* (route: string, user?: null | string) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;

  return yield* fixture.get(generationPath(route, ref), { user });
});

describe('Result pages and files', () => {
  it.effect('streams the stored bytes to the signed-in owner', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref));
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(fixture.state.result);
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
      expect(html).toContain(`src="${ORIGIN}${generationPath('image', ref)}?view=detail&amp;width=960"`);
    });
  });

  it.effect('offers a separate file download on the detail page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('results', ref));
      const html = yield* responseText(response);
      expect(html).toContain(`href="${ORIGIN}${generationPath('download', ref)}"`);
    });
  });

  it.effect("keeps the provider's signed source URL and its result_source_url field out of the HTML", () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('results');
      const html = yield* responseText(response);
      expect(html).not.toMatch(/delivery\.bfl|signature=|result_source_url/u);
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

  it.effect('serves one byte range of an original download', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref), { headers: { range: 'bytes=0-9' } });
      const bytes = yield* responseBytes(response);
      expect([response.status, bytes.byteLength, response.headers.get('content-range')]).toStrictEqual([206, 10, expect.stringMatching(/^bytes 0-9\//u)]);
    });
  });
});
