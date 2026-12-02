import { assert, describe, it } from '@effect/vitest';

import { adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';
import { markdownToAdf } from '#src/features/jira/model/markdown-adf.ts';

describe('markdownToAdf', () => {
  it('headings, bullet lists, fenced code with its language and paragraphs become rich text', () => {
    const markdown = '## Scope\n\n- the parser\n- the tests\n\n```ts\nconst x = 1;\n\nconst y = 2;\n```\n\nFirst line\nsecond line';

    assert.deepStrictEqual(markdownToAdf(markdown), {
      content: [
        {
          attrs: {
            level: 2,
          },
          content: [
            {
              text: 'Scope',
              type: 'text',
            },
          ],
          type: 'heading',
        },
        {
          content: [
            {
              content: [
                {
                  content: [
                    {
                      text: 'the parser',
                      type: 'text',
                    },
                  ],
                  type: 'paragraph',
                },
              ],
              type: 'listItem',
            },
            {
              content: [
                {
                  content: [
                    {
                      text: 'the tests',
                      type: 'text',
                    },
                  ],
                  type: 'paragraph',
                },
              ],
              type: 'listItem',
            },
          ],
          type: 'bulletList',
        },
        {
          attrs: {
            language: 'ts',
          },
          content: [
            {
              text: 'const x = 1;\n\nconst y = 2;',
              type: 'text',
            },
          ],
          type: 'codeBlock',
        },
        {
          content: [
            {
              text: 'First line',
              type: 'text',
            },
            {
              type: 'hardBreak',
            },
            {
              text: 'second line',
              type: 'text',
            },
          ],
          type: 'paragraph',
        },
      ],
      type: 'doc',
      version: 1,
    });
  });

  it('an empty description is an empty document, and a fence without a language has none', () => {
    assert.deepStrictEqual(markdownToAdf(''), {
      content: [],
      type: 'doc',
      version: 1,
    });

    assert.strictEqual(adfToMarkdown(markdownToAdf('```\nls\n```')), '```\nls\n```');
    assert.deepStrictEqual(markdownToAdf('```sh\n```').content, [
      {
        attrs: {
          language: 'sh',
        },
        content: [],
        type: 'codeBlock',
      },
    ]);
  });
});
