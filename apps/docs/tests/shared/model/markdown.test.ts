import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { codeBlock, frontMatter, mdxText, table, tableCell } from '#src/shared/model/markdown.ts';

describe('markdown', () => {
  it('escapes what MDX would read as an expression or a component, outside code spans only', () => {
    assert.strictEqual(mdxText('runs `hook <event>` for <event> with {a}'), 'runs `hook <event>` for &lt;event> with \\{a\\}');
  });

  it('escapes the pipes of a table cell, and shows an empty one as a dash', () => {
    assert.strictEqual(tableCell('`a|b`'), '`a\\|b`');
    assert.strictEqual(tableCell(''), '—');
    assert.strictEqual(table(['A', 'B'], [['1', '2']]), '| A | B |\n| --- | --- |\n| 1 | 2 |');
  });

  it('fences code with a fence longer than any it holds', () => {
    assert.strictEqual(codeBlock('sh', 'ls'), '```sh\nls\n```');
    assert.strictEqual(codeBlock('md', '```\nx\n```'), '````md\n```\nx\n```\n````');
  });

  it.effect('writes the title and description as JSON strings, which YAML reads as they are', () => {
    return Effect.gen(function* () {
      const header = yield* frontMatter('A: title', 'With "quotes"');

      assert.strictEqual(header, '---\ntitle: "A: title"\ndescription: "With \\"quotes\\""\n---');
    });
  });
});
