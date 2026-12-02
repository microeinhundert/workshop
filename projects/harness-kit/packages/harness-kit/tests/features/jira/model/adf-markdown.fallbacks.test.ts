import { assert, describe, it } from '@effect/vitest';

import { type AdfNode, adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';

/**
 * A text node with the given marks.
 */
const text = (value: string, marks: AdfNode['marks'] = []): AdfNode => {
  return {
    marks,
    text: value,
    type: 'text',
  };
};

/**
 * A paragraph of the given inline nodes.
 */
const paragraph = (...content: readonly AdfNode[]): AdfNode => {
  return {
    content,
    type: 'paragraph',
  };
};

/**
 * A document of the given blocks.
 */
const doc = (...content: readonly AdfNode[]): AdfNode => {
  return {
    content,
    type: 'doc',
  };
};

/**
 * A list item holding one paragraph of the given text and the given nested blocks.
 */
const item = (value: string, ...nested: readonly AdfNode[]): AdfNode => {
  return {
    content: [paragraph(text(value)), ...nested],
    type: 'listItem',
  };
};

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
});
