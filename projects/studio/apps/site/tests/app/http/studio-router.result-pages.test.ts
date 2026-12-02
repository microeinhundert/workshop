import { assert, describe, it } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import { decodeRef, generationPath, generationRef, ORIGIN, OWNER } from '#tests/helpers/addresses.ts';
import { NARROW_PREVIEW } from '#tests/helpers/preview-requests.ts';
import { responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Routes that expose a generation's image privately.
 */
const PRIVATE_ROUTES = [
  {
    query: '',
    route: 'results',
  },
  {
    query: NARROW_PREVIEW,
    route: 'image',
  },
  {
    query: '',
    route: 'download',
  },
];

/**
 * Completes a generation and opens one of its pages, with an optional query, as the given user.
 */
const completedPage = Effect.fn('completedPage')(function* (route: string, query = '', user: null | string = OWNER) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;

  return yield* fixture.get(generationPath(route, ref) + query, {
    user,
  });
});

/**
 * HTML of the result page of a freshly completed generation, with the generation's address.
 */
const completedResultPage = Effect.gen(function* () {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;
  const response = yield* fixture.get(generationPath('results', ref));

  return {
    html: yield* responseText(response),
    ref,
  };
});

/**
 * What the server answered a result page with: the response's status, and the alert of the Effect UI page's content.
 */
interface ResultPageAnswer {
  readonly alert: string | undefined;
  readonly status: number;
}

/**
 * The status of a result page's response and the text of the alert in its main landmark, if any.
 */
const resultPageAnswer = Effect.fn('resultPageAnswer')(function* (response: Response) {
  const html = yield* responseText(response);

  const answer: ResultPageAnswer = {
    alert: /<main\b[^]*?role="alert"[^>]*>(?<alert>[^<]*)</u.exec(html)?.groups?.alert,
    status: response.status,
  };

  return answer;
});

describe('Result pages and files', () => {
  it.effect('streams the stored bytes to the signed-in owner', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const response = yield* fixture.get(generationPath('download', ref));

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(bytes, fixture.state.result);
    });
  });

  it.effect('serves the result page as HTML', () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('results');

      assert.strictEqual(response.headers.get('content-type'), 'text/html; charset=UTF-8');
    });
  });

  it.effect('shows an inline preview for the selected generation', () => {
    return Effect.gen(function* () {
      const { html, ref } = yield* completedResultPage;

      assert.include(html, `src="${ORIGIN}${generationPath('image', ref)}?view=detail&amp;width=960&amp;version=v1"`);
    });
  });

  it.effect('answers a separate file download in the result details', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const address = yield* decodeRef(ref);
      const client = yield* fixture.rpc();

      const info = yield* client.ResultInfo(address);

      assert.strictEqual(info.downloadUrl, ORIGIN + generationPath('download', ref));
    });
  });

  it.effect("keeps the provider's signed source URL and its resultSourceUrl field out of the HTML", () => {
    return Effect.gen(function* () {
      const { html } = yield* completedResultPage;

      assert.notMatch(html, /delivery\.bfl|signature=|resultSourceUrl/u);
    });
  });

  it.effect('prevents caching private detail pages', () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('results');

      assert.strictEqual(response.headers.get('cache-control'), 'private, no-store');
    });
  });

  it.effect('streams preview images inline', () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('image', NARROW_PREVIEW);

      assert.match(response.headers.get('content-disposition') ?? '', /^inline;/u);
    });
  });

  it.effect('keeps explicit file downloads as attachments', () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('download');

      assert.match(response.headers.get('content-disposition') ?? '', /^attachment;/u);
    });
  });

  it.effect.each(PRIVATE_ROUTES)('denies another user access to /$route', ({ query, route }) => {
    return Effect.gen(function* () {
      const response = yield* completedPage(route, query, 'bob');

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect.each(PRIVATE_ROUTES)('requires sign-in for /$route', ({ query, route }) => {
    return Effect.gen(function* () {
      const response = yield* completedPage(route, query, null);

      assert.strictEqual(response.status, 401);
    });
  });

  it.effect("answers a result that does not exist with a 404 and the Effect UI page's alert", () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get(generationPath('results', generationRef('draft', 'missing')));

      const answer = yield* resultPageAnswer(response);

      assert.deepStrictEqual<ResultPageAnswer>(answer, {
        alert: 'Composition not found',
        status: 404,
      });
    });
  });

  it.effect("answers another user's result with a 404 and the Effect UI page's alert", () => {
    return Effect.gen(function* () {
      const response = yield* completedPage('results', '', 'bob');

      const answer = yield* resultPageAnswer(response);

      assert.deepStrictEqual<ResultPageAnswer>(answer, {
        alert: 'Composition not found',
        status: 404,
      });
    });
  });

  it.effect("answers an unfinished generation with a 409 and the Effect UI page's alert", () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      const response = yield* fixture.get(generationPath('results', ref));

      const answer = yield* resultPageAnswer(response);

      assert.deepStrictEqual<ResultPageAnswer>(answer, {
        alert: 'The result is not ready; poll the existing job first',
        status: 409,
      });
    });
  });

  it.effect('does not contact BFL when opening a stored result', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      forgetCalls(fixture.fetch);

      yield* fixture.get(generationPath('results', ref));

      assert.lengthOf(recordedCalls(fixture.fetch), 0);
    });
  });

  it.effect('serves one byte range of an original download', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const response = yield* fixture.get(generationPath('download', ref), {
        headers: {
          range: 'bytes=0-9',
        },
      });

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual([response.status, bytes.byteLength], [206, 10]);
      assert.match(response.headers.get('content-range') ?? '', /^bytes 0-9\//u);
    });
  });
});
