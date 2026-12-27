import { assert, describe, it } from '@effect/vitest';

import { codeTexts } from '#src/shared/model/code-texts.ts';

describe('codeTexts', () => {
  it('reads the code of fenced blocks line by line and the inline code spans outside them', () => {
    assert.deepStrictEqual(codeTexts('a `b` c\n\n```sh\nd `e`\nf\n```\n\n`g`'), ['d `e`', 'f', 'b', 'g']);
  });
});
