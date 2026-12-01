import { assert, describe, it } from '@effect/vitest';

import { includedFiles, inlineCheckedExamples } from '#src/shared/model/code-examples.ts';

describe('code examples', () => {
  it('names the TypeScript, JavaScript and JSON a page writes inline, but not a shell block', () => {
    const page = '```ts\nconst a = 1;\n```\n\n```sh\nnpm ci\n```\n\n````json title="x"\n{}\n````';

    assert.deepStrictEqual(inlineCheckedExamples(page), ['ts', 'json']);
  });

  it('names the files a page embeds', () => {
    assert.deepStrictEqual(includedFiles('<include>../../examples/a.ts</include>\n\n<include cwd>\n  examples/b.ts\n</include>'), ['../../examples/a.ts', 'examples/b.ts']);
  });
});
