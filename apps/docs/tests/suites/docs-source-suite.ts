import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Match, Option, pipe, String } from 'effect';
import type { Folder, Node } from 'fumadocs-core/page-tree';

import { docsSource } from '#src/shared/lib/docs-source.ts';

/**
 * The URL of every page of the docs.
 */
const pageUrls = () => {
  return Array.map(docsSource.getPages(), (page) => {
    return page.url;
  });
};

/**
 * The sidebar's tabs: the root folders at the top of the page tree.
 */
const tabs = () => {
  return Array.filter(docsSource.pageTree.children, (node: Node): node is Folder => {
    return node.type === 'folder' && node.root === true;
  });
};

/**
 * The tab of the given name.
 */
const tab = (name: string) => {
  return Option.getOrThrow(
    Array.findFirst(tabs(), (folder) => {
      return folder.name === name;
    }),
  );
};

/**
 * The URLs of a tab's pages, its folders' included.
 */
const tabUrls = (folder: Folder): readonly string[] => {
  const index = Array.fromNullishOr(folder.index?.url);

  return [
    ...index,
    ...Array.flatMap(folder.children, (node) => {
      return Match.value(node).pipe(
        Match.when(
          {
            type: 'page',
          },
          (page) => {
            return [page.url];
          },
        ),
        Match.when(
          {
            type: 'folder',
          },
          tabUrls,
        ),
        Match.orElse(Function.constant<readonly string[]>([])),
      );
    }),
  ];
};

/**
 * Registers the checks of the docs source of a contribution: it serves every page of `content/docs` under the docs
 * route (the given URLs among them, the generated reference too), and splits the sidebar into the guides and the API
 * reference, with every generated page in the second.
 */
export const docsSourceSuite = (expectedUrls: readonly string[]) => {
  describe('docsSource', () => {
    it('serves every page of content/docs under the docs route, an index file at its folder, the generated reference among them', () => {
      assert.includeMembers(pageUrls(), [...expectedUrls]);
    });

    it('splits the sidebar into two tabs, the guides and the API reference, and nothing outside them', () => {
      assert.deepStrictEqual(
        Array.map(tabs(), (folder) => {
          return folder.name;
        }),
        ['Guides', 'API reference'],
      );
      assert.lengthOf(docsSource.pageTree.children, 2);
    });

    it('keeps every generated page in the API reference tab and none in the guides', () => {
      const misplaced = Array.filter(tabUrls(tab('Guides')), (url) => {
        return pipe(url, String.startsWith('/docs/reference'));
      });

      assert.deepStrictEqual(misplaced, []);
      assert.isTrue(
        Array.every(tabUrls(tab('API reference')), (url) => {
          return pipe(url, String.startsWith('/docs/reference/'));
        }),
      );
    });
  });
};
