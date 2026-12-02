import { assert, describe, it } from '@effect/vitest';
import { fileRedirections, type Location, parse } from '@microeinhundert/harness-kit-shell-syntax';
import { Array } from 'effect';

import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * Where the lines run.
 */
const LOCATION: Location = {
  cwd: '/work/repo',
  environment: {},
};

/**
 * Whether each redirection of a line writes a file.
 */
const writingOf = (line: string) => {
  return Array.map(fileRedirections(parse(line).script, LOCATION), writesFile);
};

describe('writesFile', () => {
  it.each([
    {
      line: 'echo x > out.txt',
      writes: [true],
    },
    {
      line: 'echo x >> out.txt 2> err.txt',
      writes: [true, true],
    },
    {
      line: 'cat <> rw.txt',
      writes: [true],
    },
    {
      line: 'echo x >&$UNKNOWN',
      writes: [true],
    },
    {
      line: 'echo x >& out.txt',
      writes: [true],
    },
    {
      line: 'echo x 2>&1',
      writes: [false],
    },
    {
      line: 'echo x >&-',
      writes: [false],
    },
    {
      line: 'echo x > /dev/null 2>/dev/null',
      writes: [false, false],
    },
    {
      line: 'cat < in.txt 3<&0',
      writes: [false, false],
    },
  ])('$line writes a file: $writes', ({ line, writes }) => {
    assert.deepStrictEqual(writingOf(line), writes);
  });
});
