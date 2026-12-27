import { assert } from '@effect/vitest';
import { Array, Effect } from 'effect';
import type { InferPageType } from 'fumadocs-core/source';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { markdownLosses } from '#src/shared/model/processed-markdown.ts';

/**
 * What the Markdown of every page, for agents, is held to: the name of the case that asserts it.
 */
export const KEEPS_ITS_SOURCE = "keeps every heading, paragraph, list, table and code block of the page's source, and writes out what it embeds";

/**
 * Fails where the docs hold fewer than `minimumPages` pages, or where the Markdown read for a page lost something its
 * source holds.
 */
export const assertNothingLost = Effect.fnUntraced(function* <Failure, Services>(minimumPages: number, markdownOf: (page: InferPageType<typeof docsSource>) => Effect.Effect<string, Failure, Services>) {
  const pages = docsSource.getPages();

  const losses = yield* Effect.forEach(
    pages,
    Effect.fnUntraced(function* (page) {
      const source = yield* Effect.promise(() => {
        return page.data.getText('raw');
      });

      const markdown = yield* markdownOf(page);

      return Array.map(markdownLosses(source, markdown), (lost) => {
        return `${page.url}: ${lost}`;
      });
    }),
    {
      concurrency: 4,
    },
  );

  assert.isAtLeast(pages.length, minimumPages);
  assert.deepStrictEqual(Array.flatten(losses), []);
});
