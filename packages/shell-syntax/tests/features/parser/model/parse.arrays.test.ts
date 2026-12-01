import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Schema } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { ArrayValue, For, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';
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
