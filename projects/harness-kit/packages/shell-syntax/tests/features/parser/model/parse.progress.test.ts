import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, Result, Schema, String } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { limitReached, makeMeter } from '#src/features/syntax/model/work-meter.ts';
import { simpleCommandTexts } from '#tests/helpers/script-nodes.ts';

/**
 * The work a text of a few characters may take to parse: a thousand times what it takes, so that only a parser that
 * stands still spends it.
 */
const FEW_CHARACTERS = 1_000_000;

/**
 * The last code point of Unicode.
 */
const LAST_CODE_POINT = 0x10_ff_ff;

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
    return Result.liftPredicate(globalThis.String.fromCodePoint(codePoint), isUnseen, Function.constVoid);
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

/**
 * Whether the parser gets to the end of a text within the work a short one may take.
 */
const isReadThrough = (source: string) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work: FEW_CHARACTERS,
  });

  parse(source, {
    backticks: 'substitution',
    meter,
  });

  return Option.isNone(limitReached(meter));
};

describe('parse: it reads on, whatever character it stands at', () => {
  it('reads every Unicode blank and control character between two words as bash does: as a part of one word', () => {
    const stuck = Array.filter(UNSEEN_CHARACTERS, (character) => {
      return !isReadThrough(`ls a${character}b`);
    });

    const split = Array.filter(Array.difference(UNSEEN_CHARACTERS, stuck), (character) => {
      return Array.join(Array.flatten(simpleCommandTexts(parse(`ls a${character}b`).script)), ',') !== `ls,a${character}b`;
    });

    assert.isAbove(UNSEEN_CHARACTERS.length, 200);
    assert.deepStrictEqual([stuck, split], [[], []]);
  });

  it('parts words at a carriage return, which bash would keep, so that a line of a text with them is judged by its words', () => {
    assert.deepStrictEqual(simpleCommandTexts(parse('cd /srv\r\nls -l\r').script), [
      ['cd', '/srv'],
      ['ls', '-l'],
    ]);
  });

  it('reads the words after a heredoc opener to the end of the line, however many they are', () => {
    const words = pipe('a ', String.repeat(50_000));

    const result = parse(`cat <<E ; ls ${words}\nx\nE\npwd`);

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.map(simpleCommandTexts(result.script), (command) => {
        return command.length;
      }),
      [1, 50_001, 1],
    );
  });

  it.prop(
    'gets to the end of any text',
    {
      pieces: Schema.Array(PIECES),
    },
    ({ pieces }) => {
      assert.isTrue(isReadThrough(Array.join(pieces, '')));
    },
    {
      arbitrary: {
        runs: 2000,
      },
    },
  );
});
