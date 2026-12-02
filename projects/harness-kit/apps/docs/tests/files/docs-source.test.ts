import { assert, describe, it } from '@effect/vitest';
import { docsSource } from '@microeinhundert/docs/shared/lib/docs-source.ts';
import { Array, Function, Option, pipe, Result, String } from 'effect';

import { KIT_DOC_READER_PAGES } from '#src/shared/model/kit-docs-pages.ts';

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

/**
 * The ids of the sidebar's entries after its last section's heading.
 */
const lastSectionIds = () => {
  const children = docsSource.pageTree.children;

  const start = Array.findLastIndex(children, (node) => {
    return node.type === 'separator';
  });

  return pipe(
    Array.drop(children, Option.getOrElse(start, Function.constant(children.length)) + 1),
    Array.map((node) => {
      return node.$id ?? '';
    }),
  );
};

/**
 * The pages of the guide the pages of Internals link that are not pages of the docs.
 */
const missingReaderPages = () => {
  const urls = pageUrls();

  return Array.filter(KIT_DOC_READER_PAGES.toEntries(), ([, page]) => {
    return !Array.contains(urls, page);
  });
};

describe('docsSource', () => {
  it('serves every page of content/docs under the docs route, an index file at its folder, the generated reference among them', () => {
    assert.includeMembers(pageUrls(), ['/docs', '/docs/policies', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/protocol', '/docs/reference/policies', '/docs/reference/presets', '/docs/internals/hooks']);
  });

  it('lays the sidebar out in sections a newcomer follows, from the introduction to the internals', () => {
    assert.deepStrictEqual(sectionNames(), ['Getting started', 'Recipes', 'Concepts', 'Built-in Policies', 'Adapters', 'How-to guides', 'Reference', 'Help', 'Internals']);
    assert.isAbove(lastSectionIds().length, 10);
    assert.isTrue(Array.every(lastSectionIds(), String.startsWith('internals/')));
  });

  it('links each page of Internals that has one to a page of the guide that exists', () => {
    assert.deepStrictEqual(missingReaderPages(), []);
  });
});
