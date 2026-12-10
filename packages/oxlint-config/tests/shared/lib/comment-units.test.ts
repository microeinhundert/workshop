import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { type CommentLine, markerOf, unitsOf, wordsOf } from '#src/shared/lib/comment-units.ts';

/**
 * A JSDoc body line of the given text.
 */
const doc = (text: string): CommentLine => {
  return {
    frame: ' * ',
    text,
  };
};

describe('comment units', () => {
  it('splits the words of a text, keeping a backtick span and an inline tag whole', () => {
    assert.deepStrictEqual(wordsOf('Use `Effect.gen(a, b)` and {@link Some.thing here} now'), ['Use', '`Effect.gen(a, b)`', 'and', '{@link Some.thing here}', 'now']);
  });

  it('reads the marker of a list item with the spaces after it', () => {
    assert.strictEqual(markerOf('- item'), '- ');
    assert.strictEqual(markerOf('12. item'), '12. ');
    assert.strictEqual(markerOf('plain'), '');
  });

  it('groups the lines of a paragraph, a list item and its continuation, and a tag', () => {
    const units = unitsOf([doc('One.'), doc('Two.'), doc(''), doc('- item'), doc('  more'), doc('- next'), doc('@returns The answer'), doc('over two lines')]);

    assert.deepStrictEqual(
      Array.map(units, ({ kind, lines }) => {
        return [kind, Array.length(lines)];
      }),
      [
        ['plain', 2],
        ['blank', 1],
        ['item', 2],
        ['item', 1],
        ['tag', 2],
      ],
    );
  });

  it('leaves the lines of a code fence and of an example as code', () => {
    const units = unitsOf([doc('```ts'), doc('const a = 1;'), doc('```'), doc('@example'), doc('run();'), doc('@returns Nothing')]);

    assert.deepStrictEqual(
      Array.map(units, ({ kind }) => {
        return kind;
      }),
      ['fence', 'code', 'fence', 'tag', 'code', 'tag'],
    );
  });
});
