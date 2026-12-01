import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect } from 'effect';
import { deserializePageTree } from 'fumadocs-core/source/client';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';

describe('docsPageData', () => {
  it.effect('gives the MDX file a docs URL names and the sidebar that lists it', () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('');

      assert.strictEqual(data.path, 'index.mdx');
      const sidebar = deserializePageTree(data.pageTree);

      assert.deepStrictEqual(
        Array.map(sidebar.children, (node) => {
          return node.$id;
        }),
        ['index.mdx', 'guides', 'reference', 'how-it-works'],
      );
    });
  });

  it.effect('fails for a docs URL that names no page, so its prerender fails the build', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(docsPageData('no/such/page'));

      assert.isTrue(Cause.isNoSuchElementError(failure));
    });
  });
});
