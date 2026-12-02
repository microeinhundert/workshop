import { assert, describe, it } from '@effect/vitest';
import { Array, Result } from 'effect';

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
  return Array.filterMap(docsSource.pageTree.children, (node) => {
    if (node.type !== 'separator') {
      return Result.failVoid;
    }

    return Result.succeed(node.name);
  });
};

describe('docsSource', () => {
  it('serves every page of the contribution under the docs route, an index file at its folder', () => {
    assert.sameMembers(pageUrls(), ['/docs', '/docs/guides/first-steps']);
  });

  it('lays the sidebar out in the sections its meta file lists', () => {
    assert.deepStrictEqual(sectionNames(), ['Guides']);
  });
});
