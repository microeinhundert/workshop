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

describe('argvTargets of awk with its library inplace', () => {
  it.each([
    {
      args: ['-i', 'inplace', '{ print }', 'one.json'],
      name: 'takes the first operand for the program',
      want: ['one.json'],
    },
    {
      args: ['-i', 'inplace', '-e', '{ print }', 'one.json', 'two.json'],
      name: 'takes every operand for a file when -e gives the program',
      want: ['one.json', 'two.json'],
    },
    {
      args: ['--include=inplace.awk', '-f', 'edit.awk', 'one.json'],
      name: 'takes every operand for a file when -f gives the program',
      want: ['one.json'],
    },
    {
      args: ['-i', 'inplace', '--exec=edit.awk', 'one.json'],
      name: 'takes every operand for a file when --exec gives the program',
      want: ['one.json'],
    },
    {
      args: ['-i', 'inplace', '-E', 'edit.awk', 'one.json'],
      name: 'takes every operand for a file when -E gives the program',
      want: ['one.json'],
    },
    {
      args: ['-i', 'inplace', '-v', 'INPLACE_SUFFIX=.bak', '{ print n }', 'n=1', 'one.json'],
      name: 'reads a variable set among the files as no file',
      want: ['one.json'],
    },
    {
      args: ['-i', 'join', '{ print }', 'one.json'],
      name: 'writes nothing with another library',
      want: [],
    },
  ])('$name', ({ args, want }) => {
    assert.deepStrictEqual(filesOf('gawk', args), want);
  });

  it('reads awk as gawk', () => {
    assert.deepStrictEqual(filesOf('awk', ['-i', 'inplace', '{ print }', 'one.json']), ['one.json']);
  });
});
