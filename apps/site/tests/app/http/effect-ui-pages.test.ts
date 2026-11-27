import { assert, describe, it } from '@effect/vitest';
import { capturesOf } from '@studio/test-kit/html-captures.ts';
import { Array, Effect, Layer, Option, String } from 'effect';

import { EffectUiPages } from '#src/app/http/effect-ui-pages.ts';
import { errorAnswer, responseText } from '#tests/helpers/response-bodies.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A Studio whose groups page renders with Effect UI.
 */
const effectUiStudio = studio({
  replacements: Layer.succeed(EffectUiPages, ['groups']),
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

describe('Effect UI page rendering', () => {
  it.effect('renders the groups page with Remix while the switch is off', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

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
      const [state] = capturesOf(page, /<script id="state"[^>]*>([^<]*)<\/script>/gu);
      assert.strictEqual(response.status, 200);
      assert.match(page, /<title[^>]*>Groups · FLUX Person Compose Studio<\/title>/u);
      assert.match(page, /<div id="app">.*<main id="main">.*1 group.*2 images/su);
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

  it.effect('carries the CSP nonce on every script and stylesheet', () => {
    return Effect.gen(function* () {
      const fixture = yield* effectUiStudio;

      const response = yield* fixture.get('/groups');

      const page = yield* responseText(response);
      const tags = capturesOf(page, /(<(?:script|link|style)\b[^>]*>)/gu);
      const nonces = capturesOf(page, /<(?:script|link|style)\b[^>]*\bnonce="([^"]+)"/gu);
      assert.lengthOf(tags, 3);
      assert.lengthOf(nonces, 3);
      assert.isTrue(
        Array.every(nonces, (nonce) => {
          return String.includes(`script-src 'nonce-${nonce}'`)(response.headers.get('content-security-policy') ?? '');
        }),
      );
    });
  });

  it.effect('keeps the Remix pages CSP and headers', () => {
    return Effect.gen(function* () {
      const remix = yield* Effect.flatMap(studio(), (fixture) => {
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

  it.effect('answers an invalid groups query on the Effect UI path with the Remix pages 400', () => {
    return Effect.gen(function* () {
      const fixture = yield* effectUiStudio;

      const response = yield* fixture.get('/groups?cursor=');

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: 'Invalid groups query',
        },
        status: 400,
      });
    });
  });
});
