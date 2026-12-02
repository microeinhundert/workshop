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

/**
 * A table cell of the given kind holding one paragraph of the given text.
 */
const cell = (type: 'tableCell' | 'tableHeader', value: string): AdfNode => {
  return {
    content: [paragraph(text(value))],
    type,
  };
};

describe('adfToMarkdown', () => {
  it('a heading in the body renders as Markdown', () => {
    const heading: AdfNode = {
      attrs: {
        level: 2,
      },
      content: [text('Scope')],
      type: 'heading',
    };

    assert.strictEqual(adfToMarkdown(doc(heading, paragraph(text('Only the parser.')))), '## Scope\n\nOnly the parser.');
  });

  it('a bullet list renders, a nested one indented', () => {
    const nested: AdfNode = {
      content: [item('inner')],
      type: 'bulletList',
    };

    const list: AdfNode = {
      content: [item('first', nested), item('second')],
      type: 'bulletList',
    };

    assert.strictEqual(adfToMarkdown(doc(list)), '- first\n  - inner\n- second');
  });

  it('an ordered list counts from its first number, and a task list shows what is done', () => {
    const ordered: AdfNode = {
      attrs: {
        order: 3,
      },
      content: [item('three'), item('four')],
      type: 'orderedList',
    };

    const tasks: AdfNode = {
      content: [
        {
          attrs: {
            state: 'DONE',
          },
          content: [text('ship')],
          type: 'taskItem',
        },
        {
          attrs: {
            state: 'TODO',
          },
          content: [text('test')],
          type: 'taskItem',
        },
      ],
      type: 'taskList',
    };

    assert.strictEqual(adfToMarkdown(doc(ordered, tasks)), '3. three\n4. four\n\n- [x] ship\n- [ ] test');
  });

  it('a code block keeps its language', () => {
    const code: AdfNode = {
      attrs: {
        language: 'ts',
      },
      content: [text('const x = 1;')],
      type: 'codeBlock',
    };

    assert.strictEqual(adfToMarkdown(doc(code)), '```ts\nconst x = 1;\n```');
  });

  it('a table renders with the pipe escaped', () => {
    const table: AdfNode = {
      content: [
        {
          content: [cell('tableHeader', 'Case'), cell('tableHeader', 'Result')],
          type: 'tableRow',
        },
        {
          content: [cell('tableCell', 'a | b'), cell('tableCell', 'ok')],
          type: 'tableRow',
        },
      ],
      type: 'table',
    };

    assert.strictEqual(adfToMarkdown(doc(table)), '| Case | Result |\n| --- | --- |\n| a \\| b | ok |');
  });

  it('strong, code, and link marks render', () => {
    const marked = paragraph(
      text('bold', [
        {
          type: 'strong',
        },
      ]),
      text(' and '),
      text('run()', [
        {
          type: 'code',
        },
      ]),
      text(' see '),
      text('docs', [
        {
          attrs: {
            href: 'https://example.com/docs',
          },
          type: 'link',
        },
      ]),
      text(' '),
      text('old', [
        {
          type: 'strike',
        },
        {
          type: 'em',
        },
      ]),
    );

    assert.strictEqual(adfToMarkdown(doc(marked)), '**bold** and `run()` see [docs](https://example.com/docs) _~~old~~_');
  });

  it('inline nodes render as their text', () => {
    const inline = paragraph(
      {
        attrs: {
          text: '@Ada',
        },
        type: 'mention',
      },
      text(' '),
      {
        attrs: {
          text: ':tada:',
        },
        type: 'emoji',
      },
      {
        type: 'hardBreak',
      },
      {
        attrs: {
          url: 'https://example.com/T-1',
        },
        type: 'inlineCard',
      },
      text(' '),
      {
        attrs: {
          text: 'In review',
        },
        type: 'status',
      },
      text(' '),
      {
        attrs: {
          timestamp: '1767225600000',
        },
        type: 'date',
      },
    );

    assert.strictEqual(adfToMarkdown(doc(inline)), '@Ada :tada:\n<https://example.com/T-1> [In review] 2026-01-01');
  });

  it('quotes, panels, rules, media, expands and layouts render', () => {
    const quote: AdfNode = {
      content: [paragraph(text('quoted')), paragraph(text('twice'))],
      type: 'blockquote',
    };

    const panel: AdfNode = {
      content: [paragraph(text('note'))],
      type: 'panel',
    };

    const expand: AdfNode = {
      attrs: {
        title: 'Details',
      },
      content: [paragraph(text('inside'))],
      type: 'expand',
    };

    const layout: AdfNode = {
      content: [
        {
          content: [paragraph(text('left'))],
          type: 'layoutColumn',
        },
        {
          content: [paragraph(text('right'))],
          type: 'layoutColumn',
        },
      ],
      type: 'layoutSection',
    };

    const media: AdfNode = {
      content: [
        {
          type: 'media',
        },
      ],
      type: 'mediaSingle',
    };

    const rule: AdfNode = {
      type: 'rule',
    };

    assert.strictEqual(adfToMarkdown(doc(quote, panel, rule, media, expand, layout)), '> quoted\n>\n> twice\n\n> note\n\n---\n\n(attachment)\n\n**Details**\n\ninside\n\nleft\n\nright');
  });

  it('an unknown node type still shows its text', () => {
    const unknown: AdfNode = {
      content: [text('kept')],
      type: 'futureNode',
    };

    assert.strictEqual(adfToMarkdown(doc(paragraph(unknown))), 'kept');
  });
});
