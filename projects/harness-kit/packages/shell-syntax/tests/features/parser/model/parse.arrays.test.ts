import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Schema, String, Struct } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { ArrayValue, For, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';
import { parseShort } from '#tests/helpers/metered-walks.ts';
import { commandsOf, simpleCommandTexts, textsOf } from '#tests/helpers/script-nodes.ts';

/**
 * The texts of the elements of the array values in a word.
 */
const elementTexts = (word: Word) => {
  return pipe(
    word.parts,
    Array.filter(Schema.is(ArrayValue)),
    Array.flatMap(({ elements }) => {
      return textsOf(elements);
    }),
  );
};

describe('parse: array values and select', () => {
  it('reads array assignments, plain, appended and through declare, local and typeset, their elements as words', () => {
    const result = parse('x=(a "b c" $(date)) y+=(d); declare -a z=(1 [2]=two); local -r w=(\n  e # note\n  f\n); typeset v=()');
    const commands = Array.filter(commandsOf(result.script), Schema.is(SimpleCommand));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.flatMap(commands, ({ assignments }) => {
        return Array.map(assignments, ({ append, name, value }) => {
          return [name, append, elementTexts(value)];
        });
      }),
      [
        ['x', false, ['a', 'b c', '$(date)']],
        ['y', true, ['d']],
      ],
    );
    assert.deepStrictEqual(
      Array.map(Array.drop(commands, 1), ({ words }) => {
        return [textsOf(Array.dropRight(words, 1)), Array.flatMap(Array.takeRight(words, 1), elementTexts)];
      }),
      [
        [
          ['declare', '-a'],
          ['1', '[2]=two'],
        ],
        [
          ['local', '-r'],
          ['e', 'f'],
        ],
        [['typeset'], []],
      ],
    );
  });

  it('parts the elements of an array value at the blanks bash parts them at, a no-break space not among them', () => {
    const { result } = parseShort('declare x=(a\u00A0b c \u00A0\td\r\ne)');
    const declared = Array.filter(commandsOf(result.script), Schema.is(SimpleCommand));
    const words = Array.flatMap(declared, Struct.get('words'));

    assert.deepStrictEqual(Array.flatMap(words, elementTexts), ['a\u00A0b', 'c', '\u00A0', 'd', 'e']);
  });

  it('reads element assignments, a[0]=x, a[$i]+=y, m["k k"]=$z and b[c[1]]=2, with the subscript as a word of its own', () => {
    const result = parse('a[0]=x a[$i]+=y m["k k"]=$z b[c[1]]=2 plain=v cmd a[1]=w; a[0]x');
    const commands = Array.filter(commandsOf(result.script), Schema.is(SimpleCommand));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.flatMap(commands, ({ assignments }) => {
        return Array.map(assignments, ({ append, name, subscript, value }) => {
          return [name, append, Option.map(subscript, wordText), wordText(value)];
        });
      }),
      [
        ['a', false, Option.some('0'), 'x'],
        ['a', true, Option.some('$i'), 'y'],
        ['m', false, Option.some('k k'), '$z'],
        ['b', false, Option.some('c[1]'), '2'],
        ['plain', false, Option.none(), 'v'],
      ],
    );
    assert.deepStrictEqual(simpleCommandTexts(result.script), [['cmd', 'a[1]=w'], ['a[0]x']]);
  });

  it('reads a subscript with blanks and operator characters before the command as one assignment, as bash does: a[i + 1]=w, a[i<2]+=x, a[(i+1)*2]=y', () => {
    const result = parse('a[i + 1]=w a[i<2]+=x a[(i+1)*2]=y git status; b[ 2 ]=z');
    const commands = Array.filter(commandsOf(result.script), Schema.is(SimpleCommand));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.flatMap(commands, ({ assignments }) => {
        return Array.map(assignments, ({ append, name, subscript, value }) => {
          return [name, append, Option.map(subscript, wordText), wordText(value)];
        });
      }),
      [
        ['a', false, Option.some('i + 1'), 'w'],
        ['a', true, Option.some('i<2'), 'x'],
        ['a', false, Option.some('(i+1)*2'), 'y'],
        ['b', false, Option.some(' 2 '), 'z'],
      ],
    );
    assert.deepStrictEqual(simpleCommandTexts(result.script), [['git', 'status'], []]);
    assert.deepStrictEqual(
      Array.flatMap(commands, ({ assignments }) => {
        return Array.map(assignments, ({ span }) => {
          return pipe(result.source, String.slice(span.start, span.end));
        });
      }),
      ['a[i + 1]=w', 'a[i<2]+=x', 'a[(i+1)*2]=y', 'b[ 2 ]=z'],
    );
  });

  it('splits a subscript with blanks after the command word, as bash does, and one whose ] no = follows, that never closes or that spans lines', () => {
    const result = parse('echo a[i + 1]=w; a[i + 1] =w; a[1 + 1]; a[i\n+1]=w');

    assert.deepStrictEqual(simpleCommandTexts(result.script), [['echo', 'a[i', '+', '1]=w'], ['a[i', '+', '1]', '=w'], ['a[1', '+', '1]'], ['a[i'], ['+1]=w']]);
  });

  it('reads select … in …; do …; done as a loop over its words, and one without in', () => {
    const result = parse('select f in a "$b"; do echo "$f"; break; done; select g\ndo :; done');
    const loops = Array.filter(commandsOf(result.script), Schema.is(For));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.map(loops, ({ body, items, keyword, variable }) => {
        return [keyword, variable, Option.map(items, textsOf), simpleCommandTexts(body)];
      }),
      [
        ['select', 'f', Option.some(['a', '$b']), [['echo', '$f'], ['break']]],
        ['select', 'g', Option.none(), [[':']]],
      ],
    );
  });
});
