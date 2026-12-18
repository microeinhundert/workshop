import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';
import { WRITING_PROGRAM_NAMES } from '#src/features/protection/model/argv-writes.ts';

describe('WRITE_MARKER', () => {
  it('names every program the write reader reads a write from, so no such command skips the parse', () => {
    // find writes only through its actions, which the marker names instead of the program (below).
    const programs = Array.difference(WRITING_PROGRAM_NAMES, ['find']);

    const unmarked = Array.filter(programs, (program) => {
      return !WRITE_MARKER.test(`${program} notes.txt`);
    });

    assert.deepStrictEqual(unmarked, []);
  });

  it('marks a redirection and a list find writes, and leaves a command that writes nothing', () => {
    assert.isTrue(WRITE_MARKER.test('echo done > notes.txt'));
    assert.isTrue(WRITE_MARKER.test('find . -fprint list.txt'));
    assert.isFalse(WRITE_MARKER.test('git status --short'));
  });
});
