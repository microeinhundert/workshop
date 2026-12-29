import { assert, describe, it } from '@effect/vitest';
import { Array, Result } from 'effect';
import type { Folder } from 'fumadocs-core/page-tree';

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
 * The names of the sidebar's sections, in their order.
 */
const sectionNames = () => {
  const guides = Array.filter(docsSource.pageTree.children, (node): node is Folder => {
    return node.type === 'folder' && node.name === 'Guides';
  });

  return Array.filterMap(
    Array.flatMap(guides, (folder) => {
      return folder.children;
    }),
    (node) => {
      if (node.type !== 'separator') {
        return Result.failVoid;
      }

      return Result.succeed(node.name);
    },
  );
};

describe('docsSource', () => {
  it('serves every page of the contribution under the docs route, an index file at its folder', () => {
    assert.sameMembers(pageUrls(), ['/docs', '/docs/command-line', '/docs/getting-started', '/docs/glossary', '/docs/guides/first-steps', '/docs/reference/cli', '/docs/troubleshooting']);
  });

  it('lays a tab out in the sections its meta file lists', () => {
    assert.deepStrictEqual(sectionNames(), ['Get started', 'Use the fixture', 'Look up']);
  });
});
