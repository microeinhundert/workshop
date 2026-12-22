import { assert, describe, it } from '@effect/vitest';

import { type AdfNode, adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';
import { doc, item, paragraph, text } from '#tests/helpers/adf-markdown.ts';

describe('adfToMarkdown without attributes', () => {
  it('a node without the attributes or the content it usually has still renders', () => {
    const bare: readonly AdfNode[] = [
      {
        type: 'heading',
      },
      {
        type: 'codeBlock',
      },
      paragraph(
        text('plain', [
          {
            type: 'link',
          },
          {
            type: 'underline',
          },
        ]),
        {
          type: 'text',
        },
        {
          type: 'inlineCard',
        },
        {
          type: 'status',
        },
        {
          type: 'emoji',
        },
        {
          type: 'mention',
        },
        {
          attrs: {
            timestamp: 'soon',
          },
          type: 'date',
        },
      ),
      {
        content: [item('one')],
        type: 'orderedList',
      },
      {
        content: [
          {
            attrs: {
              state: 'BLOCKED',
            },
            type: 'taskItem',
          },
          {
            type: 'taskItem',
          },
        ],
        type: 'taskList',
      },
      {
        type: 'expand',
      },
      {
        type: 'table',
      },
    ];

    assert.strictEqual(adfToMarkdown(doc(...bare)), '# \n\n```\n\n```\n\n[plain]()<>[]@\n\n1. one\n\n- [ ] \n- [ ] \n\n****\n\n\n\n');
  });

  it.each([
    {
      printed: '',
      timestamp: '0x10',
    },
    {
      printed: '',
      timestamp: '1e3',
    },
    {
      printed: '',
      timestamp: '1.',
    },
    {
      printed: '1969-12-31',
      timestamp: '-86400000',
    },
  ])('a date whose timestamp is "$timestamp" reads "$printed"', ({ printed, timestamp }) => {
    const dated = {
      content: [
        {
          attrs: {
            timestamp,
          },
          type: 'date',
        },
      ],
      type: 'paragraph',
    };

    assert.strictEqual(adfToMarkdown(doc(dated)), printed);
  });
});
