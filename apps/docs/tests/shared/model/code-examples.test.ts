import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';

import { codeBlockLanguages, includedFiles, inlineCheckedExamples, unhighlightedBlocks } from '#src/shared/model/code-examples.ts';

describe('code examples', () => {
  it('names the TypeScript, JavaScript and JSON a page writes inline, but not a shell block', () => {
    const page = '```ts\nconst a = 1;\n```\n\n```sh\nnpm ci\n```\n\n````json title="x"\n{}\n````';

    assert.deepStrictEqual(inlineCheckedExamples(page), ['ts', 'json']);
  });

  it('names the files a page embeds', () => {
    assert.deepStrictEqual(includedFiles('<include>../../examples/a.ts</include>\n\n<include cwd>\n  examples/b.ts\n</include>'), ['../../examples/a.ts', 'examples/b.ts']);
  });

  it('reads the language of every fenced block, with backticks or tildes, a block nested in a longer fence included, and of every embedded file', () => {
    const page = unindent`
      ~~~sh title="x"
      npm ci
      ~~~

      ~~~~md
      ~~~
      inner
      ~~~
      ~~~~

      ~~~
      plain
      ~~~

      <include meta='title="a"'>../examples/a.config.ts</include>
      <include lang="sh">../examples/adapters/run</include>
      <include>../examples/script</include>
      <include>../examples/notes.md</include>
    `;

    assert.deepStrictEqual(codeBlockLanguages(page), ['sh', 'md', '', 'ts', 'sh', '']);
  });

  it('names the blocks the docs would not highlight: plain text, one without a language or with an unknown one', () => {
    const page = '```text\nplain\n```\n\n```\nnone\n```\n\n```harness\nFix: x\n```\n\n```npm\nnpm ci\n```\n\n```console\n$ ls\n```\n\n```klingon\nx\n```';

    assert.deepStrictEqual(unhighlightedBlocks(page), ['text', '(none)', 'klingon']);
  });
});
