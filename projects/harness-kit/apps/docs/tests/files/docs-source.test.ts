import { assert, describe, it } from '@effect/vitest';
import { docsSource } from '@microeinhundert/docs/shared/lib/docs-source.ts';
import { Array, Result } from 'effect';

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
  it('serves every page of content/docs under the docs route, an index file at its folder, the generated reference among them', () => {
    assert.includeMembers(pageUrls(), ['/docs', '/docs/policies', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/protocol', '/docs/reference/policies', '/docs/reference/presets']);
  });

  it('lays the sidebar out in sections a newcomer follows, from the introduction to help', () => {
    assert.deepStrictEqual(sectionNames(), ['Getting started', 'Recipes', 'Concepts', 'Built-in Policies', 'Adapters', 'How-to guides', 'Reference', 'Help']);
  });
});
