import { assert, describe, it } from '@effect/vitest';

import { proseLines } from '#src/shared/lib/prose-lines.ts';

describe('proseLines', () => {
  it('numbers the lines outside the code blocks as the document does', () => {
    assert.deepStrictEqual(proseLines('# Title\n```ts\nconst a = 1;\n```\n  ~~~\n  code\n  ~~~\nEnd'), [
      {
        line: 1,
        text: '# Title',
      },
      {
        line: 8,
        text: 'End',
      },
    ]);
  });

  it('reads what follows a fence that nothing closes as code', () => {
    assert.deepStrictEqual(proseLines('Before\n```\nAfter'), [
      {
        line: 1,
        text: 'Before',
      },
    ]);
  });
});
