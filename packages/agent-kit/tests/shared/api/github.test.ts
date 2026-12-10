import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Schema, String } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';

/**
 * Decodes a page of a list: its items and the total the list states.
 */
const decodePage = Schema.decodeUnknownEffect(
  Schema.Struct({
    items: Schema.Array(Schema.String),
    total: Schema.Int,
  }),
);

/**
 * How many items a full page holds.
 */
const FULL_PAGE = 100;

/**
 * Which page a path asks for, and the answer of a list of two pages: a full one, then a short one.
 */
const twoPages = (path: string) => {
  if (String.endsWith(path, 'page=1')) {
    return Effect.succeed({
      items: Array.makeBy(FULL_PAGE, Function.constant(path)),
      total: FULL_PAGE + 2,
    });
  }

  return Effect.succeed({
    items: Array.makeBy(2, Function.constant(path)),
    total: FULL_PAGE + 2,
  });
};

layer(GitHub.layerFrom(twoPages))('The GitHub reads, over pages', (it) => {
  it.effect('read pages until one is not full and ask for each by number', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const items = yield* gitHub.pages({
        decode: decodePage,
        itemsOf: (page) => {
          return page.items;
        },
        path: 'repos/a/b/pulls/1/files',
      });

      assert.lengthOf(items, FULL_PAGE + 2);
      assert.deepStrictEqual(Array.dedupe(items), ['repos/a/b/pulls/1/files?per_page=100&page=1', 'repos/a/b/pulls/1/files?per_page=100&page=2']);
    });
  });

  it.effect('add the page to a path that has a query already, and accept the total the pages state', () => {
    return Effect.gen(function* () {
      const gitHub = yield* GitHub;

      const items = yield* gitHub.pages({
        decode: decodePage,
        itemsOf: (page) => {
          return page.items;
        },
        path: 'x?a=1',
        totalOf: (page) => {
          return page.total;
        },
      });

      assert.deepStrictEqual(Array.dedupe(items), ['x?a=1&per_page=100&page=1', 'x?a=1&per_page=100&page=2']);
    });
  });
});
