import { assert, describe, it } from '@effect/vitest';
import { capturesOf } from '@microeinhundert/test-kit/features/views/lib/html-captures.ts';
import { Array, Cause, Effect, Exit, Option, pipe, String } from 'effect';
import { HttpServerResponse, Url } from 'effect/http';

import { effectUiPageResponse, routeAnswer } from '#src/app/http/effect-ui-pages.ts';
import { ORIGIN } from '#tests/helpers/addresses.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { redirectOf } from '#tests/helpers/response-redirects.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A Studio with an empty library.
 */
const effectUiStudio = studio();

/**
 * Starts a group of the given size on the fixture's prepared draft.
 */
const startGroup = Effect.fnUntraced(function* (fixture: Studio, count: number) {
  const { ref } = yield* fixture.prepared;

  yield* fixture.tool('compose_generate_group', {
    count,
    draftId: ref.draftId,
    requestId: 'group-request',
  });
});

/**
 * The status and body of a response.
 */
const answerOf = Effect.fnUntraced(function* (response: Response) {
  return {
    body: yield* responseText(response),
    status: response.status,
  };
});

/**
 * The Worker's answer to the given path.
 */
const workerAnswer = Effect.fnUntraced(function* (path: string) {
  const fixture = yield* effectUiStudio;

  return yield* Effect.flatMap(fixture.get(path), answerOf);
});

/**
 * The answer the Effect UI pages give the given path of the fixture's origin before rendering it.
 */
const routeAnswerAt = (path: string) => {
  return Effect.map(Effect.fromResult(Url.fromString(path, ORIGIN)), (url) => {
    return Option.map(routeAnswer(url), HttpServerResponse.toWeb);
  });
};

/**
 * The answer the Effect UI pages give the given path before rendering it; a path they leave to its page ends the test
 * as a defect.
 */
const routeAnswerOf = Effect.fnUntraced(function* (path: string) {
  const answer = yield* routeAnswerAt(path);

  if (Option.isNone(answer)) {
    return yield* Effect.die(`No route answer for ${path}`);
  }

  return answer.value;
});

describe('Effect UI pages', () => {
  describe('rendering', () => {
    it.effect('server-renders the stored groups with the state the client adopts', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;
        yield* startGroup(fixture, 2);

        const response = yield* fixture.get('/groups');

        const page = yield* responseText(response);
        const [state] = capturesOf(page, /<script type="application\/json" id="state">([^<]*)<\/script>/gu);
        assert.strictEqual(response.status, 200);
        assert.isTrue(pipe(page, String.startsWith('<!DOCTYPE html>')));
        assert.match(page, /<script nonce="[^"]+" src="\/assets\/hydrate\.js\?v=[^"]+" type="module"><\/script>/u);
        assert.match(page, /<title[^>]*>Groups · FLUX Person Compose Studio<\/title>/u);
        assert.match(page, /<div id="app">.*<main id="main"[^>]*>.*1 group.*2 images/su);
        assert.include(state, '"~query"');
        assert.include(state, 'group-request');
      });
    });

    it.effect('server-renders the empty groups copy', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;

        const page = yield* Effect.flatMap(fixture.get('/groups'), responseText);

        assert.include(page, 'No groups yet');
      });
    });

    it.effect('links the deployed script that hydrates the page', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;
        const page = yield* Effect.flatMap(fixture.get('/groups'), responseText);
        const [href] = capturesOf(page, /<script nonce="[^"]+" src="([^"]+)" type="module">/gu);

        const script = yield* fixture.get(href ?? '');

        const source = yield* responseText(script);
        assert.strictEqual(script.status, 200);
        assert.include(script.headers.get('content-type'), 'javascript');
        assert.isNotEmpty(source);
      });
    });

    it.effect('carries the CSP nonce on every script it runs and every stylesheet', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;

        const response = yield* fixture.get('/groups');

        const page = yield* responseText(response);
        const tags = capturesOf(page, /(<(?:script(?! type="application\/json")|link|style)\b[^>]*>)/gu);
        const nonces = capturesOf(page, /<(?:script|link|style)\b[^>]*\bnonce="([^"]+)"/gu);
        assert.lengthOf(tags, 2);
        assert.lengthOf(nonces, 2);
        assert.isTrue(
          Array.every(nonces, (nonce) => {
            return pipe(response.headers.get('content-security-policy') ?? '', String.includes(`script-src 'nonce-${nonce}'`));
          }),
        );
      });
    });

    it.effect('answers with private, uncached HTML whose referrer is withheld and whose content type is not sniffed', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;

        const response = yield* fixture.get('/groups');

        assert.deepStrictEqual(
          Array.map(['cache-control', 'referrer-policy', 'x-content-type-options', 'content-type'], (name) => {
            return response.headers.get(name);
          }),
          ['private, no-store', 'no-referrer', 'nosniff', 'text/html; charset=UTF-8'],
        );
      });
    });

    it.effect('redirects an invalid groups query on the Effect UI path to the groups page without it', () => {
      return Effect.gen(function* () {
        const fixture = yield* effectUiStudio;

        const response = yield* fixture.get('/groups?cursor=');

        assert.deepStrictEqual(redirectOf(response), {
          location: '/groups',
          status: 307,
        });
      });
    });
  });

  describe('route answers', () => {
    it.effect('redirects a URL Effect UI normalises permanently to its printed route', () => {
      return Effect.gen(function* () {
        const answer = yield* routeAnswerOf('/groups/');

        assert.deepStrictEqual(redirectOf(answer), {
          location: '/groups',
          status: 308,
        });
      });
    });

    it.effect('redirects a trailing-slash path no page matches permanently to the path without it', () => {
      return Effect.gen(function* () {
        const answer = yield* routeAnswerOf('/nope/');

        assert.deepStrictEqual(redirectOf(answer), {
          location: '/nope',
          status: 308,
        });
      });
    });

    it.effect('answers a path no page matches with the Worker 404', () => {
      return Effect.gen(function* () {
        const answer = yield* Effect.flatMap(routeAnswerOf('/nope'), answerOf);
        const worker = yield* workerAnswer('/nope');

        assert.deepStrictEqual(answer, worker);
        assert.strictEqual(answer.status, 404);
      });
    });

    it.effect('redirects a search its route cannot decode temporarily to the URL without the keys it cannot decode', () => {
      return Effect.gen(function* () {
        const answer = yield* routeAnswerOf('/groups?cursor=&x=1');

        assert.deepStrictEqual(redirectOf(answer), {
          location: '/groups?x=1',
          status: 307,
        });
      });
    });

    it.effect('redirects a normalised URL with a search it cannot decode temporarily to its printed route', () => {
      return Effect.gen(function* () {
        const answer = yield* routeAnswerOf('/groups/?cursor=');

        assert.deepStrictEqual(redirectOf(answer), {
          location: '/groups',
          status: 307,
        });
      });
    });

    it.effect('leaves a URL its page renders to the page', () => {
      return Effect.gen(function* () {
        const answer = yield* routeAnswerAt('/groups?x=1');

        assert.isTrue(Option.isNone(answer));
      });
    });

    it.effect('ends a render whose root never initialised as a defect', () => {
      return Effect.gen(function* () {
        const exit = yield* Effect.exit(
          effectUiPageResponse(
            {
              nonce: 'nonce',
              scriptHref: '/assets/hydrate.js',
              stylesheetHref: '/studio.css',
            },
            {
              bodyAttributes: '',
              head: '',
              html: '',
              htmlAttributes: '',
              model: undefined,
              state: {},
            },
            Option.none(),
          ),
        );

        assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
      });
    });
  });
});
