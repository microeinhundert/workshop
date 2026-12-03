import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { argvTargets } from '#src/features/protection/model/argv-writes.ts';

/**
 * The files the command would write, as written.
 */
const filesOf = (program: string, args: readonly string[]) => {
  return Array.map(argvTargets(program, args), ({ file }) => {
    return file;
  });
};

describe('argvTargets of sed -i', () => {
  it.each([
    {
      args: ['-i', 's/a/b/', 'one.json', 'two.json'],
      name: 'takes the first operand for the script when no -e or -f gives one',
      want: ['one.json', 'two.json'],
    },
    {
      args: ['-i.bak', 's/a/b/', 'one.json'],
      name: 'takes the first operand for the script with a backup suffix',
      want: ['one.json'],
    },
    {
      args: ['-i', '', 's/a/b/', 'one.json'],
      name: 'leaves out the empty suffix of the BSD form',
      want: ['one.json'],
    },
    {
      args: ['-i', '-e', 's/a/b/', 'one.json', 'two.json'],
      name: 'takes every operand for a file when -e gives the script',
      want: ['one.json', 'two.json'],
    },
    {
      args: ['--in-place', '-f', 'edit.sed', 'one.json'],
      name: 'takes every operand for a file when -f gives the script',
      want: ['one.json'],
    },
    {
      args: ['-i', '--expression=s/a/b/', 'one.json'],
      name: 'takes every operand for a file when --expression gives the script',
      want: ['one.json'],
    },
    {
      args: ['s/a/b/', 'one.json'],
      name: 'writes nothing without -i',
      want: [],
    },
  ])('$name', ({ args, want }) => {
    assert.deepStrictEqual(filesOf('sed', args), want);
  });

  it('reads gsed as sed', () => {
    assert.deepStrictEqual(filesOf('gsed', ['-i', 's/a/b/', 'one.json']), ['one.json']);
  });
});
