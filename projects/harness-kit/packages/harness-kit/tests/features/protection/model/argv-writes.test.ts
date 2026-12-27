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
        args: ['-i', '-es/a/b/', 'one.json'],
        name: 'takes every operand for a file when -e gives the script in its own word',
        want: ['one.json'],
      },
      {
        args: ['-i', '-nes/a/b/p', 'one.json'],
        name: 'takes every operand for a file when -e gives the script at the end of a cluster',
        want: ['one.json'],
      },
      {
        args: ['-ne', 's/a/b/p', '-i', 'one.json'],
        name: 'takes every operand for a file when a cluster that ends in -e takes the script from the next word',
        want: ['one.json'],
      },
      {
        args: ['-i.before', 's/a/b/', 'one.json'],
        name: 'reads no -e or -f in the letters of a backup suffix',
        want: ['one.json'],
      },
      {
        args: ['-nl5', '-i', 's/a/b/', '--', 'one.json', '-e'],
        name: 'takes every word after -- for a file',
        want: ['one.json', '-e'],
      },
      {
        args: ['-I', '', 's/a/b/', 'one.json'],
        name: 'reads the -I of the BSD form as an edit in place too',
        want: ['one.json'],
      },
      {
        args: ['s/a/b/', 'one.json'],
        name: 'writes nothing without -i',
        want: [],
      },
      {
        args: ['-l', '-i', '', '-e', 's/a/b/', 'one.json'],
        name: 'takes the -i after the -l of BSD, a flag, for the edit in place',
        want: ['one.json'],
      },
      {
        args: ['-El', '-i.bak', 's/a/b/', 'one.json'],
        name: 'takes the -i after a cluster that ends in the -l of BSD for the edit in place',
        want: ['one.json'],
      },
      {
        args: ['-n', '-fedit.sed', 'one.json'],
        name: 'writes nothing where the i is of the script file its own word names',
        want: [],
      },
    ])('$name', ({ args, want }) => {
      assert.deepStrictEqual(filesOf('sed', args), want);
    });

    it('reads gsed as sed', () => {
      assert.deepStrictEqual(filesOf('gsed', ['-i', 's/a/b/', 'one.json']), ['one.json']);
    });
  });

  describe('of perl and ruby', () => {
    it.each([
      {
        args: ['-0777pi', '-e', 's/a/b/', 'one.json'],
        name: 'takes every operand of an edit in place for a file when -e gives the program, which is none',
        program: 'perl',
        want: ['one.json'],
      },
      {
        args: ['-i', '-pE', 's/a/b/', '-e', 's/c/d/', '--', 'one.json', 'two.json'],
        name: 'reads neither the program of -E nor a second one of -e as a file',
        program: 'perl',
        want: ['one.json', 'two.json'],
      },
      {
        args: ['-pi.bak', 'fix.pl', 'one.json'],
        name: 'takes the first operand for the script when no -e gives a program',
        program: 'perl',
        want: ['one.json'],
      },
      {
        args: ['-MList::Util=sum', '-ne', 'print', 'one.json'],
        name: 'writes nothing where the i is of a module name',
        program: 'perl',
        want: [],
      },
      {
        args: ['-W', '-i.bak', '-ne', 'print', 'one.json'],
        name: 'reads the option after a bare -W, whose level only its own word holds',
        program: 'ruby',
        want: ['one.json'],
      },
      {
        args: ['-E', 'ascii', '-pi', 'fix.rb', 'one.json'],
        name: 'takes the first operand for the script beside -E, which names an encoding and no program',
        program: 'ruby',
        want: ['one.json'],
      },
      {
        args: ['report.rb', '-i', 'one.json'],
        name: 'writes nothing where the -i is of the script',
        program: 'ruby',
        want: [],
      },
    ])('$program: $name', ({ args, program, want }) => {
      assert.deepStrictEqual(filesOf(program, args), want);
    });
  });

  describe('of awk with its library inplace', () => {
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
