import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { blocksWithoutKnownLanguage, codeBlockLanguages, includedFiles, inlineCheckedExamples } from '#src/shared/model/code-examples.ts';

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

  it('names the blocks that name no language or an unknown one, but accepts plain text', () => {
    const page = unindent`
      ~~~text title="What the agent reads"
      Fix: x
      ~~~

      ~~~
      none
      ~~~

      ~~~harness
      Fix: x
      ~~~

      ~~~npm
      npm ci
      ~~~

      ~~~console
      $ ls
      ~~~

      ~~~klingon
      x
      ~~~

      <include>../examples/script</include>
    `;

    assert.deepStrictEqual(blocksWithoutKnownLanguage(page), ['(none)', 'harness', 'klingon', '(none)']);
  });
});
