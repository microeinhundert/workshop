import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { braceAlternatives } from '#src/shared/model/glob-match.ts';

describe('braceAlternatives', () => {
  it.each([
    {
      text: '{.claude/settings.json,x}',
      want: ['.claude/settings.json', 'x'],
    },
    {
      text: 'a/{b,c/d}/e',
      want: ['a/b/e', 'a/c/d/e'],
    },
    {
      text: '{a,{b,c}}x',
      want: ['ax', 'bx', 'cx'],
    },
    {
      text: '{x,}y',
      want: ['xy', 'y'],
    },
    {
      text: 'file{1..3}.txt',
      want: ['file{1..3}.txt'],
    },
    {
      text: 'echo {} plain',
      want: ['echo {} plain'],
    },
    {
      text: 'open{a,b',
      want: ['open{a,b'],
    },
  ])('expands $text the way bash does', ({ text, want }) => {
    assert.deepStrictEqual(braceAlternatives(text), Option.some(want));
  });

  it('gives up on more alternatives than a guard reads, so the caller treats the text as unresolved', () => {
    assert.isTrue(Option.isNone(braceAlternatives('{a,b,c,d}{a,b,c,d}{a,b,c,d}{a,b,c,d}{a,b,c,d}')));
  });
});
