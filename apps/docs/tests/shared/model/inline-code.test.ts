import { assert, describe, it } from '@effect/vitest';

import { inlineCodeParts } from '#src/shared/model/inline-code.ts';

describe('inlineCodeParts', () => {
  it('splits a sentence into its words and what it quotes as code', () => {
    const parts = inlineCodeParts('You write them once, and `settings sync` puts them where they belong.');

    assert.deepStrictEqual(parts, [
      {
        isCode: false,
        text: 'You write them once, and ',
      },
      {
        isCode: true,
        text: 'settings sync',
      },
      {
        isCode: false,
        text: ' puts them where they belong.',
      },
    ]);
  });

  it('reads code at the start and at the end of a sentence', () => {
    const parts = inlineCodeParts('`release` or `status`');

    assert.deepStrictEqual(parts, [
      {
        isCode: true,
        text: 'release',
      },
      {
        isCode: false,
        text: ' or ',
      },
      {
        isCode: true,
        text: 'status',
      },
    ]);
  });

  it('keeps a sentence without code, and a backtick that closes nothing, as they are', () => {
    assert.deepStrictEqual(inlineCodeParts('Aim a head.'), [
      {
        isCode: false,
        text: 'Aim a head.',
      },
    ]);
    assert.deepStrictEqual(inlineCodeParts('A lone ` stays.'), [
      {
        isCode: false,
        text: 'A lone ` stays.',
      },
    ]);
  });
});
