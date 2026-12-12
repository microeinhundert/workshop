import { assert, layer } from '@effect/vitest';
import { answerAlways, scriptedEffect } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function, Schema, String } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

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
 * Decodes a page of texts.
 */
const decodeTexts = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

/**
 * How many items a full page holds.
 */
const FULL_PAGE = 100;

/**
 * The answer of a list of two pages, a full one stating the first total, then a short one stating the last; every
 * item is the path that asked for its page.
 */
const twoPages = (firstTotal: number, lastTotal: number) => {
  return (path: string) => {
    if (String.endsWith(path, 'page=1')) {
      return Effect.succeed({
        items: Array.makeBy(FULL_PAGE, Function.constant(path)),
        total: firstTotal,
      });
    }

    return Effect.succeed({
      items: Array.makeBy(2, Function.constant(path)),
      total: lastTotal,
    });
  };
};

/**
 * The answer of every page of a list, the same whatever page is asked for.
 */
const everyPage = (size: number, total: number) => {
  return Function.constant(
    Effect.succeed({
      items: Array.makeBy(size, Function.constant('x')),
      total,
    }),
  );
};

/**
 * The stand-in for `gh api <path>`, which each case scripts with the answer it reads.
 */
const get = scriptedEffect<readonly [path: string], Schema.Json, GitHubFailed, never>(twoPages(FULL_PAGE + 2, FULL_PAGE + 2));

/**
 * Reads the pages of a list at a path, checking the total each page states.
 */
const pagesWithTotal = (gitHub: GitHub['Service'], path: string) => {
  return gitHub.pages({
    decode: decodePage,
    itemsOf: (page) => {
      return page.items;
    },
    path,
    totalOf: (page) => {
      return page.total;
    },
  });
};

layer(GitHub.layerFrom(get.run))('The GitHub reads', (it) => {
  it.effect('read pages until one is not full and ask for each by number', () => {
    return Effect.gen(function* () {
      answerAlways(get, twoPages(FULL_PAGE + 2, FULL_PAGE + 2));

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
      answerAlways(get, twoPages(FULL_PAGE + 2, FULL_PAGE + 2));

      const gitHub = yield* GitHub;
      const items = yield* pagesWithTotal(gitHub, 'x?a=1');

      assert.deepStrictEqual(Array.dedupe(items), ['x?a=1&per_page=100&page=1', 'x?a=1&per_page=100&page=2']);
    });
  });

  it.effect('of a failed read, pass the failure on as it is', () => {
    return Effect.gen(function* () {
      answerAlways(get, () => {
        return GitHubFailed.make({
          message: 'down',
        });
      });

      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodeTexts,
          itemsOf: Function.identity,
          path: 'repos/a/b',
        }),
      );

      assert.strictEqual(failure.message, 'down');
    });
  });

  it.effect('of an answer of another shape, fail with GitHubFailed naming the path', () => {
    return Effect.gen(function* () {
      answerAlways(get, Function.constant(Effect.succeed('no')));

      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(gitHub.read('repos/a/b', decodeTexts));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'repos/a/b');
    });
  });

  it.effect('of a list that never ends, fail with GitHubFailed at the page cap instead of reading on', () => {
    return Effect.gen(function* () {
      answerAlways(get, everyPage(FULL_PAGE, 0));

      const gitHub = yield* GitHub;

      const failure = yield* Effect.flip(
        gitHub.pages({
          decode: decodePage,
          itemsOf: (page) => {
            return page.items;
          },
          path: 'repos/a/b/pulls/1/files',
        }),
      );

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'does not end within the first 100 pages');
    });
  });

  it.effect('of a list that states more items than it gave, fail with GitHubFailed, since a short page that is not the last would hide the items after it', () => {
    return Effect.gen(function* () {
      answerAlways(get, everyPage(30, 40));

      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(pagesWithTotal(gitHub, 'repos/a/b/commits/abc/check-runs'));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, '30 items, fewer than the 40');
    });
  });

  it.effect('of a short second page whose total is larger than what was read, fail where the last page states more than the pages gave (a check that stops after the first page misses it)', () => {
    return Effect.gen(function* () {
      answerAlways(get, twoPages(102, 150));

      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(pagesWithTotal(gitHub, 'repos/a/b/commits/abc/check-runs'));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, '102 items, fewer than the 150');
    });
  });

  it.effect('of pages that state different totals, compare the last page’s total, since the first page’s 102 is met but the last page’s 200 is not', () => {
    return Effect.gen(function* () {
      answerAlways(get, twoPages(102, 200));

      const gitHub = yield* GitHub;
      const failure = yield* Effect.flip(pagesWithTotal(gitHub, 'repos/a/b/commits/abc/check-runs'));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, '102 items, fewer than the 200');
    });
  });
});
