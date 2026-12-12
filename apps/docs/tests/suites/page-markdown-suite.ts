import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { pageMarkdown } from '#src/shared/lib/docs-llms.ts';
import { docsSource } from '#src/shared/lib/docs-source.ts';
import { markdownLosses } from '#src/shared/model/processed-markdown.ts';
import { RENDER_TIMEOUT } from '#tests/helpers/route-response.ts';

/**
 * Registers the check that the Markdown of every page of a contribution, for agents, keeps what its source holds: the
 * pages number at least `minimumPages`.
 */
export const pageMarkdownSuite = (minimumPages: number) => {
  describe('The Markdown of every page, for agents', () => {
    it.effect(
      "keeps every heading, paragraph, list, table and code block of the page's source, and writes out what it embeds",
      () => {
        return Effect.gen(function* () {
          const pages = docsSource.getPages();

          const losses = yield* Effect.forEach(
            pages,
            Effect.fnUntraced(function* (page) {
              const source = yield* Effect.promise(() => {
                return page.data.getText('raw');
              });

              const markdown = yield* pageMarkdown(page);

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
      },
      RENDER_TIMEOUT,
    );
  });
};
