import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { shellProgram, shellWord } from '#src/shared/model/printed-text.ts';

describe('a word of a command a message prints', () => {
  it.each([
    {
      name: 'feature/login-2',
      word: 'feature/login-2',
    },
    {
      name: '/work/my project',
      word: "'/work/my project'",
    },
    {
      name: "it's",
      word: "'it'\\''s'",
    },
    {
      name: '--max-warnings=0',
      word: '--max-warnings=0',
    },
    {
      name: 'DESTDIR=/work/out',
      word: 'DESTDIR=/work/out',
    },
    {
      name: '--warnings-as-errors=*',
      word: "'--warnings-as-errors=*'",
    },
    // zsh reads `=ls` as the path of the program `ls`.
    {
      name: '=ls',
      word: "'=ls'",
    },
    {
      name: '',
      word: "''",
    },
  ])('shellWord gives $name as $word', ({ name, word }) => {
    assertSome(shellWord(name), word);
  });

  it.each([
    {
      name: 'node_modules/.bin/eslint',
      word: 'node_modules/.bin/eslint',
    },
    {
      name: 'MODE=strict',
      word: "'MODE=strict'",
    },
    {
      name: 'time',
      word: "'time'",
    },
  ])('shellProgram gives $name, the first word of a command, as $word', ({ name, word }) => {
    assertSome(shellProgram(name), word);
  });

  it('there is none for a name with a line feed, whose escape would name another', () => {
    assertNone(shellWord('/state/a\nb'));
    assertNone(shellProgram('/state/a\nb'));
  });
});
