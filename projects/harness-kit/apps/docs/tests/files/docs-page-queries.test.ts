import { assert, describe, it } from '@effect/vitest';
import { docsPageData } from '@microeinhundert/docs/pages/docs/docs-page/docs-page-queries.ts';
import { Array, Cause, Effect, Option } from 'effect';
import type { Folder } from 'fumadocs-core/page-tree';
import { deserializePageTree } from 'fumadocs-core/source/client';

describe('docsPageData', () => {
  it.effect('gives the MDX file a docs URL names and the sidebar that lists it, its tabs holding open sections', () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('');

      assert.strictEqual(data.path, '(guides)/index.mdx');
      const sidebar = deserializePageTree(data.pageTree);

      const tabs = Array.filter(sidebar.children, (node) => {
        return node.type === 'folder' && node.root === true;
      });

      const guides = Option.getOrThrow(
        Array.findFirst(tabs, (tab): tab is Folder => {
          return tab.type === 'folder' && tab.$id === '(guides)';
        }),
      );

      const sections = Array.filter(guides.children, (node) => {
        return node.type === 'separator';
      });

      assert.lengthOf(tabs, 2);
      assert.strictEqual(Option.getOrThrow(Array.head(guides.children)).$id, '(guides)/index.mdx');
      assert.lengthOf(sections, 8);
      assert.isTrue(
        Array.every(guides.children, (node) => {
          return node.type !== 'folder';
        }),
      );
    });
  });

  it.effect("gives what the page's head says of it: its title, its description and its path below the site's base", () => {
    return Effect.gen(function* () {
      const data = yield* docsPageData('getting-started/quick-start/');

      assert.deepStrictEqual(data.summary, {
        description: 'Write a first harness.config.ts, turn the hooks on, and watch a call being refused.',
        path: 'docs/getting-started/quick-start',
        title: 'Quick start',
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
