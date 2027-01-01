import { assert, describe, it } from '@effect/vitest';

import { brokenLines, withoutLoneWord } from '#src/features/map/model/broken-lines.ts';

/**
 * Whether a line has at most twelve letters.
 */
const isShort = (line: string) => {
  return line.length <= 12;
};

describe('The lines of a text', () => {
  it.each([
    {
      lines: ['one two', 'three four'],
      name: 'after a space',
      text: 'one two three four',
    },
    {
      lines: ['a half-', 'finished map'],
      name: 'after a hyphen between letters',
      text: 'a half-finished map',
    },
    {
      lines: ['wait 10-12', 'days'],
      name: 'not inside a span of numbers',
      text: 'wait 10-12 days',
    },
    {
      lines: ['bread –', 'fresh today'],
      name: 'after a dash',
      text: 'bread – fresh today',
    },
    {
      lines: ['a', 'neverendingw', 'ord b'],
      name: 'inside a word alone that is too long for one',
      text: 'a neverendingword b',
    },
  ])('end $name', ({ lines, text }) => {
    assert.deepStrictEqual(brokenLines(text, isShort), lines);
  });

  it('take several spaces for one', () => {
    assert.deepStrictEqual(brokenLines('  one \n two ', isShort), ['one two']);
  });

  it.each([
    {
      after: ['one two', 'three four'],
      before: ['one two three', 'four'],
      name: 'gets the word before it',
    },
    {
      after: ['one two', 'three'],
      before: ['one two', 'three'],
      name: 'stays where the line before it has no more than two',
    },
    {
      after: ['one two three', 'four five'],
      before: ['one two three', 'four five'],
      name: 'is none where two stand there',
    },
    {
      after: ['one two three'],
      before: ['one two three'],
      name: 'is none on the only line',
    },
  ])('a word alone on the last one $name', ({ after, before }) => {
    assert.deepStrictEqual(withoutLoneWord(before), after);
  });
});
