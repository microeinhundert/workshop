import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, Result, Schema, String, Struct } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { Heredoc, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { parseShort } from '#tests/helpers/metered-walks.ts';
import { commandsOf, simpleCommandTexts } from '#tests/helpers/script-nodes.ts';

/**
 * The last code point of Unicode.
 */
const LAST_CODE_POINT = 0x10_ff_ff;

/**
 * More words than Node's call stack holds calls: a function that does nothing but call itself ends after about 10,400,
 * so a reader that calls itself for every word cannot get through them. More words prove no more, and a busy machine
 * takes longer for four times as many than Vitest gives a test.
 */
const MANY_WORDS = 12_000;

/**
 * Whether a character is a blank, a separator, a control or a format character in Unicode, those that part words here
 * aside: the space, the tab and the newline, and the carriage return, which the parser takes for a blank.
 */
const isUnseen = (character: string) => {
  return /^[\s\p{Cc}\p{Cf}\p{Z}]$/u.test(character) && !/^[ \t\r\n]$/u.test(character);
};

/**
 * Every {@link isUnseen} character of Unicode.
 */
const UNSEEN_CHARACTERS = pipe(
  Array.range(0, LAST_CODE_POINT),
  Array.filterMap((codePoint) => {
    return Result.liftPredicate(String.String.fromCodePoint(codePoint), isUnseen, Function.constVoid);
  }),
);

/**
 * What the texts of the property are made of: every character the lexer or the parser reads as more than itself, some
 * of them joined as they open something, and the blanks a shell does not know as such.
 */
const PIECES = Schema.Literals([
  ' ',
  '\t',
  '\n',
  '\r',
  '\f',
  '\v',
  '\u0000',
  '\u0085',
  '\u00A0',
  '\u2028',
  '\u3000',
  '\uFEFF',
  '\\',
  "'",
  '"',
  '`',
  '$',
  '#',
  '=',
  '~',
  '!',
  '&',
  '|',
  ';',
  '<',
  '>',
  '(',
  ')',
  '{',
  '}',
  '[',
  ']',
  '2',
  'a',
  'a=(',
  'a[',
  '$(',
  '$((',
  '${',
  "$'",
  '<<a',
  '<<-a ',
  '[[ ',
  'if ',
  'case a in ',
]);

describe('parse: it reads on, whatever character it stands at', () => {
  it('reads every Unicode blank and control character between two words as bash does: as a part of one word', () => {
    const stuck = Array.filter(UNSEEN_CHARACTERS, (character) => {
      return !parseShort(`ls a${character}b`).reachedEnd;
    });

    const split = Array.filter(UNSEEN_CHARACTERS, (character) => {
      return Array.join(Array.flatten(simpleCommandTexts(parseShort(`ls a${character}b`).result.script)), ',') !== `ls,a${character}b`;
    });

    assert.isAbove(UNSEEN_CHARACTERS.length, 200);
    assert.deepStrictEqual([stuck, split], [[], []]);
  });

  it('finds no body for a heredoc whose line is the last of the text, though its delimiter is empty', () => {
    const bodies = Array.map(["cat <<''", "cat <<''\n"], (source) => {
      const commands = Array.filter(commandsOf(parseShort(source).result.script), Schema.is(SimpleCommand));
      const heredocs = Array.filter(Array.flatMap(commands, Struct.get('redirections')), Schema.is(Heredoc));

      return Array.map(heredocs, Struct.get('body'));
    });

    assert.deepStrictEqual(bodies, [[Option.none()], [Option.some('')]]);
  });

  it('parts words at a carriage return, which bash would keep, so that a line of a text with them is judged by its words', () => {
    assert.deepStrictEqual(simpleCommandTexts(parse('cd /srv\r\nls -l\r').script), [
      ['cd', '/srv'],
      ['ls', '-l'],
    ]);
  });

  it('reads the words after a heredoc opener to the end of the line, however many they are', () => {
    const words = pipe('a ', String.repeat(MANY_WORDS));

    const result = parse(`cat <<E ; ls ${words}\nx\nE\npwd`);

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.map(simpleCommandTexts(result.script), (command) => {
        return command.length;
      }),
      [1, MANY_WORDS + 1, 1],
    );
  });

  it.prop(
    'gets to the end of any text',
    {
      pieces: Schema.NonEmptyArray(PIECES),
    },
    ({ pieces }) => {
      assert.isTrue(parseShort(Array.join(pieces, '')).reachedEnd);
    },
    {
      arbitrary: {
        runs: 2000,
        size: 16,
      },
    },
  );
});
