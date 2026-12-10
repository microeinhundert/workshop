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

describe('argvTargets', () => {
  describe('of sed -i', () => {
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

  describe('of programs whose options take values', () => {
    it.each([
      {
        args: ['-n', '5', 'secret.key'],
        name: 'does not read the value of a shred option as a file',
        program: 'shred',
        want: ['secret.key'],
      },
      {
        args: ['-m', '755', 'tool', 'bin'],
        name: 'does not read the mode of install as a source',
        program: 'install',
        want: ['bin', 'bin/tool'],
      },
      {
        args: ['-t', 'dist', 'a.txt'],
        name: 'still guards the folder cp -t names, and the entry of each source in it',
        program: 'cp',
        want: ['dist', 'dist/a.txt'],
      },
      {
        args: ['--target-directory', 'dist', 'a.txt'],
        name: 'guards the folder of --target-directory in its separate-word form',
        program: 'cp',
        want: ['dist', 'dist/a.txt'],
      },
      {
        args: ['--target-directory=dist', 'a.txt'],
        name: 'guards the folder of --target-directory=',
        program: 'install',
        want: ['dist', 'dist/a.txt'],
      },
      {
        args: ['-rt', 'dist', 'a.txt'],
        name: 'guards the folder of -t inside a cluster',
        program: 'cp',
        want: ['dist', 'dist/a.txt'],
      },
      {
        args: ['-S', '.bak', 'a.txt', 'b.txt'],
        name: 'does not read the backup suffix of mv as a source',
        program: 'mv',
        want: ['b.txt', 'b.txt/a.txt', 'a.txt'],
      },
      {
        args: ['-t', 'dist', 'a.txt', 'b.txt'],
        name: 'removes every source of mv -t, the last included',
        program: 'mv',
        want: ['dist', 'dist/a.txt', 'dist/b.txt', 'a.txt', 'b.txt'],
      },
      {
        args: ['-e', 'ssh', 'src/', 'host:dst'],
        name: 'keeps reading every non-dash word of rsync as an operand, its grammar being unknown',
        program: 'rsync',
        want: ['host:dst', 'host:dst/ssh', 'host:dst/'],
      },
      {
        args: ['--reference', 'ref.txt', 'a.txt'],
        name: 'does not read the reference file of chmod as the mode, so every operand is changed',
        program: 'chmod',
        want: ['a.txt'],
      },
    ])('$program: $name', ({ args, program, want }) => {
      assert.deepStrictEqual(filesOf(program, args), want);
    });
  });
});
