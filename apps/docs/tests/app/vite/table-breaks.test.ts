import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Match, Predicate } from 'effect';

import { rehypeTableBreaks } from '#src/app/vite/table-breaks.ts';
import type { HtmlNode } from '#src/shared/model/html-tree.ts';

/**
 * An element that holds the given nodes.
 */
const element = (tagName: string, children: readonly HtmlNode[]): HtmlNode => {
  return {
    children,
    tagName,
    type: 'element',
  };
};

/**
 * A text.
 */
const textNode = (value: string): HtmlNode => {
  return {
    type: 'text',
    value,
  };
};

/**
 * A page that holds a table whose one cell holds the nodes.
 */
const pageWithCell = (children: readonly HtmlNode[]): HtmlNode => {
  return {
    children: [element('table', [element('tbody', [element('tr', [element('td', children)])])])],
    type: 'root',
  };
};

/**
 * What a page shows, with a `¦` for a break that is offered everywhere, a `+` for one before a number and a `·` for one
 * inside a name.
 */
const shown = (node: HtmlNode): string => {
  if (Predicate.isNotUndefined(node.value)) {
    return node.value;
  }

  return Match.value(node).pipe(
    Match.when(
      {
        properties: {
          className: ['number-break'],
        },
        tagName: 'wbr',
      },
      Function.constant('+'),
    ),
    Match.when(
      {
        properties: {
          className: ['name-break'],
        },
        tagName: 'wbr',
      },
      Function.constant('·'),
    ),
    Match.when(
      {
        tagName: 'wbr',
      },
      Function.constant('¦'),
    ),
    Match.orElse(() => {
      return Array.join(Array.map(node.children ?? [], shown), '');
    }),
  );
};

describe('rehypeTableBreaks', () => {
  it.each([
    {
      code: '{"maxLines":120,"offset":-1,"role":"ready"}',
      name: 'after a comma and after the colon of a key, before a number only where the table is not wide',
      offered: '{"maxLines":+120,¦"offset":+-1,¦"role":¦"ready"}',
    },
    {
      code: '["committed","pushed"]',
      name: 'between the values of a list',
      offered: '["committed",¦"pushed"]',
    },
    {
      code: '".claude/rules/harness"',
      name: 'after each slash of a path',
      offered: '".claude/¦rules/¦harness"',
    },
    {
      code: `<bash|zsh|"fish"|'sh'>`,
      name: 'between the alternatives of a flag',
      offered: `<bash|¦zsh|¦"fish"|¦'sh'>`,
    },
    {
      code: 'merged_into_default',
      name: 'after the underscores of a name of three words or more',
      offered: 'merged_¦into_¦default',
    },
    {
      code: 'mcp__codegraph__codegraph_explore',
      name: 'after a doubled underscore, never inside it',
      offered: 'mcp__¦codegraph__¦codegraph_¦explore',
    },
    {
      code: 'https://example.org/docs',
      name: 'after the host of an address, never inside its protocol',
      offered: 'https://example.org/¦docs',
    },
    {
      code: 'targets[].outputDirectory',
      name: 'inside a long name, before its dot and its capitals, where the table is narrow',
      offered: 'targets[]·.output·Directory',
    },
    {
      code: "Level.make('Bright')",
      name: 'inside a long call, after its bracket, where the table is narrow',
      offered: "Level·.make(·'Bright')",
    },
    {
      code: 'STAGE_PERMISSIONS',
      name: 'inside a long name, after its underscore, where the table is narrow',
      offered: 'STAGE_·PERMISSIONS',
    },
  ])('offers a break $name', ({ code, offered }) => {
    const page = rehypeTableBreaks()(pageWithCell([element('code', [textNode(code)])]));

    assert.strictEqual(shown(page), offered);
  });

  it.each([
    {
      code: '^[A-Za-z][A-Za-z0-9 _-]{0,31}$',
      name: 'a pattern with a count',
    },
    {
      code: '[0,-1]',
      name: 'a list of numbers',
    },
    {
      code: '{ "ref": "main" }, 1, 2',
      name: 'code that has a space there',
    },
    {
      code: '/repo',
      name: 'a slash that starts a path',
    },
    {
      code: '".claude/"',
      name: 'a slash that ends one',
    },
    {
      code: 'UserPromptSubmit, node_modules, tsconfig.json',
      name: 'a name of 16 characters or fewer',
    },
  ])('leaves $name whole', ({ code }) => {
    const page = rehypeTableBreaks()(pageWithCell([element('code', [textNode(code)])]));

    assert.strictEqual(shown(page), code);
  });

  it('offers a break in code inside another element, and none in the text beside it or in code outside a table', () => {
    const code = element('code', [element('span', [textNode('a,b')])]);

    const page = rehypeTableBreaks()({
      children: [code, pageWithCell([textNode('one/two '), element('a', [code])])],
      type: 'root',
    });

    assert.strictEqual(shown(page), 'a,bone/two a,¦b');
  });

  it('leaves a comment in code as it is', () => {
    const page = pageWithCell([
      element('code', [
        {
          type: 'comment',
          value: 'a,b',
        },
      ]),
    ]);

    assert.deepStrictEqual(rehypeTableBreaks()(page), page);
  });
});
