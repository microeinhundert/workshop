import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String } from 'effect';
import { flattenTree } from 'fumadocs-core/page-tree';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { tab, tabs } from '#tests/helpers/docs-tabs.ts';

/**
 * The URL of every page of the docs.
 */
const pageUrls = () => {
  return Array.map(docsSource.getPages(), (page) => {
    return page.url;
  });
};

/**
 * The URLs of the pages of the tab of the given name, its folders' included.
 */
const tabUrls = (name: string) => {
  return Array.map(flattenTree([tab(name)]), ({ url }) => {
    return url;
  });
};

/**
 * Registers the checks of the docs source of a contribution: it serves every page of `content/docs`
 * under the docs route (the given URLs among them, the generated reference too), and splits the
 * sidebar into the guides and the API reference, with every generated page in the second.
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
      const misplaced = Array.filter(tabUrls('Guides'), (url) => {
        return pipe(url, String.startsWith('/docs/reference'));
      });

      assert.deepStrictEqual(misplaced, []);
      assert.isTrue(
        Array.every(tabUrls('API reference'), (url) => {
          return pipe(url, String.startsWith('/docs/reference/'));
        }),
      );
    });
  });
};
