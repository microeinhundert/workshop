import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { decodeRef, generationPath, viewUrl } from '#tests/helpers/addresses.ts';
import { errorAnswer, html } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

import toggle from '#src/features/generations/ui/favorite-toggle/favorite-toggle.module.css';
import actions from '#src/features/generations/ui/generation-card-actions/generation-card-actions.module.css';

/**
 * The favorites page of the gallery.
 */
const FAVORITES_PATH = studioRoutes.pages.generations.href(null, {
  searchParams: {
    filter: 'favorites',
  },
});

/**
 * Every capture of a pattern's first group in a page.
 */
const capturesOf = (page: string, pattern: RegExp) => {
  return Array.map(Array.fromIterable(String.matchAll(pattern)(page)), (match) => {
    return match[1];
  });
};

/**
 * The result links of the cards a page renders, in order.
 */
const cardLinks = (page: string) => {
  return capturesOf(page, new RegExp(`<a\\b(?=[^>]*\\bclass="${actions.view}")(?=[^>]*\\bhref="([^"]+)")[^>]*>`, 'gu'));
};

/**
 * The pressed state of every star a page renders, in order.
 */
const starStates = (page: string) => {
  return capturesOf(page, new RegExp(`<button\\b(?=[^>]*\\bclass="${toggle.toggle}")(?=[^>]*\\baria-pressed="([^"]+)")[^>]*>`, 'gu'));
};

describe('Favorites across reloads', () => {
  it.effect('renders a starred generation starred again when its pages are loaded anew', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);
      const client = yield* fixture.rpc();

      yield* client.Favorite(address);

      const gallery = yield* html(fixture);
      const result = yield* html(fixture, generationPath('results', generation.ref));
      assert.deepStrictEqual([starStates(gallery), starStates(result)], [['true'], ['true']]);
    });
  });

  it.effect('renders an unstarred generation unstarred when its pages are loaded anew', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);
      const client = yield* fixture.rpc();
      yield* client.Favorite(address);

      yield* client.Unfavorite(address);

      const gallery = yield* html(fixture);
      const favorites = yield* html(fixture, FAVORITES_PATH);
      assert.deepStrictEqual(starStates(gallery), ['false']);
      assert.include(favorites, 'No favorites yet.');
    });
  });

  it.effect('lists only the favorites under the favorites filter', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;
      yield* fixture.completed;
      const client = yield* fixture.rpc();
      const firstAddress = yield* decodeRef(first.ref);
      const secondAddress = yield* decodeRef(second.ref);
      yield* client.Favorite(firstAddress);
      yield* client.Favorite(secondAddress);

      const page = yield* html(fixture, FAVORITES_PATH);

      assert.sameMembers(cardLinks(page), [viewUrl(first.ref), viewUrl(second.ref)]);
    });
  });

  it.effect('never lists a deleted generation as a favorite', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);
      const client = yield* fixture.rpc();
      yield* client.Favorite(address);

      yield* client.DeleteGeneration(address);

      const page = yield* html(fixture, FAVORITES_PATH);
      const failure = yield* Effect.flip(client.Favorite(address));
      assert.deepStrictEqual(cardLinks(page), []);
      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('marks the favorites entry of the sidebar as the current page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const page = yield* html(fixture, FAVORITES_PATH);

      assert.match(page, /<a aria-current="page"[^>]*href="\/generations\?filter=favorites"/u);
    });
  });

  it.effect('answers an unknown filter with a 400 and its JSON error body', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/generations?filter=everything');

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: 'Invalid generations query',
        },
        status: 400,
      });
    });
  });
});
