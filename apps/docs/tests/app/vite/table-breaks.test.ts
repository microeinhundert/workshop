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
 * What a page shows, with a `¦` for a break that is offered everywhere, a `+` for one before a number, a `·` for one
 * inside a long name and a `˙` for one inside a short name.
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
        properties: {
          className: ['short-name-break'],
        },
        tagName: 'wbr',
      },
      Function.constant('˙'),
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
      code: String.raw`[^\p{White_Space}\p{Cc}\p{Ll}]`,
      name: "between the properties of a pattern's characters",
      offered: String.raw`[^\p{White_Space}¦\p{Cc}¦\p{Ll}]`,
    },
    {
      code: String.raw`[^\P{L}\p{Script=Latin}\P{Nd}]`,
      name: 'between properties a pattern leaves out or names with a value',
      offered: String.raw`[^\P{L}¦\p{Script=Latin}¦\P{Nd}]`,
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
    {
      code: 'UserPromptSubmit, node_modules, tsconfig.json',
      name: 'inside a name of 13 to 16 characters, where the table is the narrowest',
      offered: 'User˙Prompt˙Submit, node_modules, tsconfig˙.json',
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
      code: 'defineConfig, GIT_SAFETY, runHook',
      name: 'a name of 12 characters or fewer',
    },
  ])('leaves $name whole', ({ code }) => {
    const page = rehypeTableBreaks()(pageWithCell([element('code', [textNode(code)])]));

    assert.strictEqual(shown(page), code);
  });

  it('offers a break in code inside another element, and none in code outside a table', () => {
    const code = element('code', [element('span', [textNode('a,b')])]);

    const page = rehypeTableBreaks()({
      children: [code, pageWithCell([element('a', [code])])],
      type: 'root',
    });

    assert.strictEqual(shown(page), 'a,ba,¦b');
  });

  it('offers a break inside a name of a text, as in the title of a link, and none elsewhere in the text', () => {
    const page = rehypeTableBreaks()(pageWithCell([textNode('one/two, SetColorPresets or '), element('a', [textNode('RemoveScreenDrawings')])]));

    assert.strictEqual(shown(page), 'one/two, Set˙Color˙Presets or Remove·Screen·Drawings');
  });

  it('leaves a text outside a table as it is', () => {
    const page = element('p', [textNode('RemoveScreenDrawings')]);

    assert.deepStrictEqual(rehypeTableBreaks()(page), page);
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
