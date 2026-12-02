import { assert, describe, it } from '@effect/vitest';
import { pageMarkdown } from '@microeinhundert/docs/shared/lib/docs-llms.ts';
import { docsSource } from '@microeinhundert/docs/shared/lib/docs-source.ts';
import { markdownLosses } from '@microeinhundert/docs/shared/model/processed-markdown.ts';
import { RENDER_TIMEOUT } from '@microeinhundert/docs/tests/helpers/route-response.ts';
import { Array, Effect } from 'effect';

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

        assert.isAbove(pages.length, 40);
        assert.deepStrictEqual(Array.flatten(losses), []);
      });
    },
    RENDER_TIMEOUT,
  );
});
