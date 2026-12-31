import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect } from 'effect';
import { flattenTree } from 'fumadocs-core/page-tree';
import { deserializePageTree } from 'fumadocs-core/source/client';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';
import { docsSource } from '#src/shared/lib/docs-source.ts';

describe('docsPageData', () => {
  it.effect('gives the MDX file a docs URL names and the sidebar that lists it, a tab each for the guides and the reference', () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('');

      assert.strictEqual(data.path, '(guides)/index.mdx');
      const sidebar = deserializePageTree(data.pageTree);

      assert.deepStrictEqual(
        Array.map(sidebar.children, (node) => {
          return node.$id;
        }),
        ['(guides)', 'reference'],
      );
    });
  });

  it.effect('describes the pages before and after in words alone, and leaves the code of a description to the Markdown for agents', () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('');

      const kept = Array.map(flattenTree(docsSource.getPageTree().children), ({ description }) => {
        return description;
      });

      assert.include(kept, 'What `fixture` prints when it fails.');
      assert.include(data.pageTree.data, 'What fixture prints when it fails.');
      assert.notInclude(data.pageTree.data, 'What `fixture` prints');
    });
  });

  it.effect("gives what the page's head says of it: its title, its description and its path below the site's base", () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('guides/first-steps/');

      assert.deepStrictEqual(data.summary, {
        description: 'Run the fixture and read what it prints.',
        path: 'docs/guides/first-steps',
        title: 'First steps',
      });
    });
  });

  it.effect('fails for a docs URL that names no page, so its prerender fails the build', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(docsPageData('no/such/page'));

      assert.isTrue(Cause.isNoSuchElementError(failure));
    });
  });
});
