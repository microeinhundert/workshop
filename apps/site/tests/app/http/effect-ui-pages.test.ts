import { assert, describe, it } from '@effect/vitest';
import { capturesOf } from '@studio/test-kit/html-captures.ts';
import { Array, Cause, Effect, Exit, Layer, Option, String } from 'effect';
import { Url } from 'effect/http';

import { effectUiPageResponse, EffectUiPages, routeAnswer } from '#src/app/http/effect-ui-pages.ts';
import { ORIGIN } from '#tests/helpers/addresses.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A Studio whose groups page renders with Effect UI.
 */
const effectUiStudio = studio({
  replacements: Layer.succeed(EffectUiPages, ['groups']),
});

/**
 * A Studio whose pages all render with Remix.
 */
const remixStudio = studio({
  replacements: Layer.succeed(EffectUiPages, []),
});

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
 * The page's CSP with its nonce blanked, so two responses' policies compare by everything but their nonce.
 */
const policyWithoutNonce = (response: Response) => {
  return Option.fromNullishOr(response.headers.get('content-security-policy')).pipe(Option.map(String.replaceAll(/'nonce-[^']+'/gu, "'nonce'")));
};

/**
 * The status and location of a redirect.
 */
const redirectOf = (response: Response) => {
  return {
    location: response.headers.get('location'),
    status: response.status,
  };
};

describe('Effect UI page rendering', () => {
  it.effect('renders the groups page with Remix while the switch is off', () => {
    return Effect.gen(function* () {
      const fixture = yield* remixStudio;

      const response = yield* fixture.get('/groups');

      const page = yield* responseText(response);
      assert.strictEqual(response.status, 200);
      assert.notInclude(page, 'id="state"');
    });
  });

  it.effect('server-renders the stored groups with the state the client adopts', () => {
    return Effect.gen(function* () {
      const fixture = yield* effectUiStudio;
      yield* startGroup(fixture, 2);

      const response = yield* fixture.get('/groups');

      const page = yield* responseText(response);
      const [state] = capturesOf(page, /<script type="application\/json" id="state">([^<]*)<\/script>/gu);
      assert.strictEqual(response.status, 200);
      assert.isTrue(String.startsWith('<!DOCTYPE html>')(page));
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
          return String.includes(`script-src 'nonce-${nonce}'`)(response.headers.get('content-security-policy') ?? '');
        }),
      );
    });
  });

  it.effect('keeps the Remix pages CSP and headers', () => {
    return Effect.gen(function* () {
      const remix = yield* Effect.flatMap(remixStudio, (fixture) => {
        return fixture.get('/groups');
      });

      const effectUi = yield* Effect.flatMap(effectUiStudio, (fixture) => {
        return fixture.get('/groups');
      });

      assert.deepStrictEqual(policyWithoutNonce(effectUi), policyWithoutNonce(remix));
      assert.deepStrictEqual(
        Array.map(['cache-control', 'referrer-policy', 'x-content-type-options', 'content-type'], (name) => {
          return effectUi.headers.get(name);
        }),
        Array.map(['cache-control', 'referrer-policy', 'x-content-type-options', 'content-type'], (name) => {
          return remix.headers.get(name);
        }),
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
 * The Remix pages' answer to the given path.
 */
const remixAnswer = Effect.fnUntraced(function* (path: string) {
  const fixture = yield* remixStudio;

  return yield* Effect.flatMap(fixture.get(path), answerOf);
});

/**
 * The answer the Effect UI pages give the given path of the fixture's origin before rendering it.
 */
const routeAnswerAt = (path: string) => {
  return Effect.map(Effect.fromResult(Url.fromString(path, ORIGIN)), routeAnswer);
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

describe('Effect UI page route answers', () => {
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

  it.effect('answers a path no page matches with the Remix pages 404', () => {
    return Effect.gen(function* () {
      const answer = yield* Effect.flatMap(routeAnswerOf('/nope'), answerOf);
      const remix = yield* remixAnswer('/nope');

      assert.deepStrictEqual(answer, remix);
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

  it.effect('ends a render whose root never initialised as a defect, the opaque 500 of a failing Remix page', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(
        effectUiPageResponse(
          {
            nonce: 'nonce',
            scriptHref: '/boot.js',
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
          200,
        ),
      );

      assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
    });
  });
});
