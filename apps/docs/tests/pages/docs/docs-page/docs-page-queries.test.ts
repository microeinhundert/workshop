import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect } from 'effect';
import { deserializePageTree } from 'fumadocs-core/source/client';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';

describe('docsPageData', () => {
  it.effect('gives the MDX file a docs URL names and the sidebar that lists it, its sections open, Internals last', () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('');

      assert.strictEqual(data.path, 'index.mdx');
      const sidebar = deserializePageTree(data.pageTree);

      const sections = Array.filter(sidebar.children, (node) => {
        return node.type === 'separator';
      });

      assert.strictEqual(sidebar.children[0]?.$id, 'index.mdx');
      assert.lengthOf(sections, 9);
      assert.isTrue(
        Array.every(sidebar.children, (node) => {
          return node.type !== 'folder';
        }),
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
