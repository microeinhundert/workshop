import { assert, describe, it } from '@effect/vitest';
import { Array, Function, String } from 'effect';

import type { CommentLine } from '#src/shared/lib/comment-units.ts';
import { COMMENT_WIDTH, overWidthLines, rewrapLines } from '#src/shared/lib/comment-wrap.ts';

/**
 * A JSDoc body line of the given text: framed by ` * `, or by ` *` alone where the text is empty.
 */
const doc = (text: string): CommentLine => {
  if (String.isEmpty(text)) {
    return {
      frame: ' *',
      text,
    };
  }

  return {
    frame: ' * ',
    text,
  };
};

/**
 * Words of the given length, each a letter repeated, joined by spaces, to build text of a known width.
 */
const words = (count: number, length: number) => {
  const word = String.repeat('w', length);

  return Array.join(Array.replicate(word, count), ' ');
};

describe('comment wrap', () => {
  describe('overWidthLines', () => {
    it('names no line of a comment within the width', () => {
      assert.deepStrictEqual(overWidthLines([doc('A short line.'), doc('Another one.')]), []);
    });

    it('names a line past the width that a break could shorten', () => {
      assert.deepStrictEqual(overWidthLines([doc('A short line.'), doc(words(30, 5))]), [1]);
    });

    it('leaves a line alone that is one word, such as an address', () => {
      assert.deepStrictEqual(overWidthLines([doc(`https://example.test/${String.repeat('a', COMMENT_WIDTH)}`)]), []);
    });

    it('leaves a code fence, a table and an indented example alone', () => {
      const long = words(30, 5);

      assert.deepStrictEqual(overWidthLines([doc('```ts'), doc(long), doc('```'), doc(`| ${long} |`), doc(`    ${long}`)]), []);
    });

    it('leaves the lines after an `@example` tag alone, up to the next tag', () => {
      const long = words(30, 5);

      assert.deepStrictEqual(overWidthLines([doc('@example'), doc(long), doc('@returns The answer')]), []);
    });

    it('leaves a line alone whose spacing aligns columns', () => {
      assert.deepStrictEqual(overWidthLines([doc(`${words(12, 5)}   aligned   ${words(12, 5)}`)]), []);
    });
  });

  describe('rewrapLines', () => {
    it('balances a paragraph over as few lines as the width allows', () => {
      const lines = rewrapLines([doc(words(30, 5)), doc('tail.')]);

      assert.deepStrictEqual(
        Array.map(lines, (line) => {
          return line.length <= COMMENT_WIDTH;
        }),
        Array.map(lines, Function.constTrue),
      );

      assert.deepStrictEqual(lines, [` * ${words(16, 5)}`, ` * ${words(14, 5)} tail.`]);
    });

    it('keeps the paragraphs and blocks around the one it fills', () => {
      const lines = rewrapLines([doc('Before.'), doc(''), doc(words(30, 5)), doc(''), doc('```ts'), doc(words(30, 5)), doc('```')]);

      assert.deepStrictEqual(lines, [' * Before.', ' *', ` * ${words(15, 5)}`, ` * ${words(15, 5)}`, ' *', ' * ```ts', ` * ${words(30, 5)}`, ' * ```']);
    });

    it('leaves a paragraph within the width as it is, even where its neighbour is filled again', () => {
      const lines = rewrapLines([doc(words(30, 5)), doc(''), doc('Short.'), doc('Lines.')]);

      assert.deepStrictEqual(lines.slice(-3), [' *', ' * Short.', ' * Lines.']);
    });

    it('keeps a list item as one, its continuation indented under the text', () => {
      const lines = rewrapLines([doc(`- ${words(30, 5)}`), doc('  tail of the item.'), doc('- Next item.')]);

      assert.deepStrictEqual(lines, [` * - ${words(17, 5)}`, ` *   ${words(13, 5)} tail of the item.`, ' * - Next item.']);
    });

    it('starts no line with a word that would open a list item, a tag or markup', () => {
      const lines = rewrapLines([doc(`${words(12, 5)} - ${words(11, 5)} @tag 2. #1 ${words(6, 5)}`)]);

      assert.isFalse(
        Array.some(lines, (line) => {
          return /^ \* (?:-|@|2\.|#)/u.test(line);
        }),
      );
    });

    it('leaves a paragraph alone that it balanced before', () => {
      const lines = rewrapLines([doc(words(19, 5)), doc('tail.')]);

      const again = rewrapLines(
        Array.map(lines, (line) => {
          return doc(String.slice(line, 3));
        }),
      );

      assert.deepStrictEqual(again, lines);
    });

    it('keeps a backtick span and an inline tag whole', () => {
      const span = '`Effect.gen(function* () { return 1; })`';
      const lines = rewrapLines([doc(`${words(18, 5)} ${span} and {@link Some.thing here} more words.`)]);

      assert.isTrue(
        Array.some(lines, (line) => {
          return String.includes(line, span);
        }),
      );

      assert.isTrue(
        Array.some(lines, (line) => {
          return String.includes(line, '{@link Some.thing here}');
        }),
      );
    });

    it('puts a word that is longer than the width on a line of its own', () => {
      const address = `https://example.test/${String.repeat('a', COMMENT_WIDTH)}`;
      const lines = rewrapLines([doc(`${words(18, 5)} see ${address}`)]);

      assert.deepStrictEqual(lines, [` * ${words(18, 5)} see`, ` * ${address}`]);
    });

    it('wraps a line comment under its own marker', () => {
      const lines = rewrapLines([
        {
          frame: '  // ',
          text: words(30, 5),
        },
      ]);

      assert.deepStrictEqual(lines, [`  // ${words(15, 5)}`, `  // ${words(15, 5)}`]);
    });
  });
});
