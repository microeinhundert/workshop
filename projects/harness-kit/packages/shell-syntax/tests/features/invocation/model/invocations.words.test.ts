import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String, Struct } from 'effect';

import { invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { summarize, TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The words of every invocation of a command line, each as its text and whether it expands.
 */
const wordsOf = (source: string) => {
  return Array.map(invocations(parse(source).script, TEST_LOCATION), ({ words }) => {
    return Array.map(words, ({ expands, text }) => {
      return [text, expands];
    });
  });
};

describe('the words of an invocation', () => {
  it('tell a single-quoted or escaped $ from an expansion', () => {
    assert.deepStrictEqual(wordsOf('sed -i \'s/x/$A$/\' $B \\$C "$D" f'), [
      [
        ['sed', false],
        ['-i', false],
        ['s/x/$A$/', false],
        ['$B', true],
        ['$C', false],
        ['$D', true],
        ['f', false],
      ],
    ]);
  });

  it('count a substitution as an expansion', () => {
    assert.deepStrictEqual(wordsOf('tee $(pwd)/x `id`'), [
      [['pwd', false]],
      [['id', false]],
      [
        ['tee', false],
        ['$(pwd)/x', true],
        ['`id`', true],
      ],
    ]);
  });

  it('are those of every command of a pipe, in order', () => {
    assert.deepStrictEqual(wordsOf("echo '$A' | tee $A"), [
      [
        ['echo', false],
        ['$A', false],
        ['tee', false],
        ['$A', true],
      ],
    ]);
  });

  it('are read past any number of options of a wrapper, and past the double dash that ends them', () => {
    const commands = summarize(`env ${pipe('-i ', String.repeat(20_000))}-- git push`);

    assert.deepStrictEqual(Array.map(commands, Struct.get('command')), ['git push']);
  });

  it('are those of the script a wrapper runs, in the invocation of its own', () => {
    assert.deepStrictEqual(wordsOf(`sh -c "echo '\\$A'"`), [
      [
        ['echo', false],
        ['$A', false],
      ],
    ]);
  });
});
