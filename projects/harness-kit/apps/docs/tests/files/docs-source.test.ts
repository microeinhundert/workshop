import { assert, describe, it } from '@effect/vitest';
import { docsSource } from '@microeinhundert/docs/shared/lib/docs-source.ts';
import { Array, Function, Match, Option, pipe, Result, String } from 'effect';
import type { Folder, Node } from 'fumadocs-core/page-tree';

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
  return Array.filterMap(docsSource.pageTree.children, (node: Node) => {
    if (node.type !== 'folder' || node.root !== true) {
      return Result.failVoid;
    }

    return Result.succeed(node);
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
 * The names of a tab's sections, in their order.
 */
const sectionNames = (folder: Folder) => {
  return Array.filterMap(folder.children, (node) => {
    if (node.type !== 'separator') {
      return Result.failVoid;
    }

    return Result.succeed(node.name);
  });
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

describe('docsSource', () => {
  it('serves every page of content/docs under the docs route, an index file at its folder, the generated reference among them', () => {
    assert.includeMembers(pageUrls(), ['/docs', '/docs/policies', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/protocol', '/docs/reference/policies', '/docs/reference/policies/push-target', '/docs/reference/presets']);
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

  it('lays the guides out as a learning path, from the introduction to help', () => {
    assert.deepStrictEqual(sectionNames(tab('Guides')), ['Get started', 'Recipes', 'Built-in Policies', 'Concepts', 'Connect your tools', 'Extend', 'Operate', 'Help']);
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
