import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Schema } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { ArrayValue, For, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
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
