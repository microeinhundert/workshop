import { assert, describe, it } from '@effect/vitest';

import { nameSegments, patternSegments, segmentsMeet } from '#src/shared/model/glob-match.ts';

describe('segmentsMeet', () => {
  it.each([
    {
      case: 'two plain paths meet only when equal',
      left: nameSegments('/work/.claude/settings.json'),
      right: nameSegments('/work/.claude/settings.json'),
      want: true,
    },
    {
      case: 'a plain path does not meet another plain path',
      left: nameSegments('/work/notes.txt'),
      right: nameSegments('/work/.claude/settings.json'),
      want: false,
    },
    {
      case: 'a wildcard segment meets a name it matches, dot names too',
      left: patternSegments('/work/.claude/*.json'),
      right: nameSegments('/work/.claude/settings.json'),
      want: true,
    },
    {
      case: 'a wildcard segment does not meet a name it cannot match',
      left: patternSegments('/work/dist/*.js'),
      right: nameSegments('/work/.claude/settings.json'),
      want: false,
    },
    {
      case: '`**` meets any number of segments, none included',
      left: patternSegments('**/.claude/settings.json'),
      right: nameSegments('/home/agent/.claude/settings.json'),
      want: true,
    },
    {
      case: 'a path followed by `**` meets everything below it, a folder holding the other path',
      left: patternSegments('/work/.claude/**'),
      right: nameSegments('/work/.claude/settings.json'),
      want: true,
    },
    {
      case: 'two wildcard segments may always name the same entry',
      left: patternSegments('/work/*.json'),
      right: patternSegments('/work/harness.*'),
      want: true,
    },
    {
      case: 'braces meet each of their alternatives',
      left: patternSegments('/work/.claude/{settings,notes}.json'),
      right: nameSegments('/work/.claude/settings.json'),
      want: true,
    },
    {
      case: 'a name segment holding a wildcard character is still a plain name',
      left: nameSegments('/work/a*b'),
      right: nameSegments('/work/axb'),
      want: false,
    },
  ])('$case', ({ left, right, want }) => {
    assert.strictEqual(segmentsMeet(left, right), want);
    assert.strictEqual(segmentsMeet(right, left), want);
  });

  it('reads a shell brace sequence in a pattern as a wildcard, since it names any of its steps', () => {
    assert.isTrue(segmentsMeet(patternSegments('/work/file{1..3}.txt'), nameSegments('/work/file2.txt')));
  });
});
