import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, Schema, String } from 'effect';

import { unindent } from '#src/shared/lib/unindent.ts';

/**
 * A line of text without a line break: what a snippet's line holds.
 */
const Line = Schema.String.check(Schema.isPattern(/^[^\n]*$/u));

/**
 * Indentation of spaces only, of up to eight of them.
 */
const Indentation = Schema.Int.check(
  Schema.isBetween({
    maximum: 8,
    minimum: 0,
  }),
);

describe('unindent', () => {
  describe('as a tagged template', () => {
    it('drops the empty first line, the blank last line and the common indentation', () => {
      const text = unindent`
        {
          "name": "studio"
        }
      `;

      assert.strictEqual(text, '{\n  "name": "studio"\n}');
    });

    it('keeps the lines of an interpolated value as they are', () => {
      const body = 'one\n    two';

      const text = unindent`
        start:
          ${body}
        end
      `;

      assert.strictEqual(text, 'start:\n  one\n    two\nend');
    });

    it('counts a line that opens with an interpolated value', () => {
      const name = 'studio';

      const text = unindent`
          ${name}
        end
      `;

      assert.strictEqual(text, '  studio\nend');
    });

    it('interpolates numbers, booleans and big integers as text', () => {
      assert.strictEqual(unindent`${1} ${true} ${2n}`, '1 true 2');
    });

    it('ignores blank lines when it measures the indentation', () => {
      const text = unindent`
          one

          two
      `;

      assert.strictEqual(text, 'one\n\ntwo');
    });

    it('leaves a first line with text where it is and outside the measure', () => {
      const text = unindent`first
          second
            third`;

      assert.strictEqual(text, 'first\nsecond\n  third');
    });

    it('keeps a last line with text', () => {
      const text = unindent`
        one
        two`;

      assert.strictEqual(text, 'one\ntwo');
    });

    it('reads escapes as the template spells them', () => {
      const text = unindent`
        printf 'a\\n'
        echo \`date\`
      `;

      assert.strictEqual(text, "printf 'a\\n'\necho `date`");
    });

    it('returns an empty text for an empty template', () => {
      assert.strictEqual(unindent``, '');
      assert.strictEqual(
        unindent`
        `,
        '',
      );
    });
  });

  describe('as a function', () => {
    it('unindents a text', () => {
      assert.strictEqual(unindent('\n    a\n      b\n  '), 'a\n  b');
    });

    it('returns a text without line breaks as it is', () => {
      assert.strictEqual(unindent('  a  '), '  a  ');
    });

    it.prop('strips an indentation added to every line of a text', [Schema.NonEmptyArray(Line), Indentation], ([lines, width]) => {
      const text = pipe(lines, Array.map(String.trimStart), Array.join('\n'));

      const indented = pipe(
        text,
        String.split('\n'),
        Array.map((line) => {
          if (String.isEmpty(line)) {
            return line;
          }

          return pipe(' ', String.repeat(width), String.concat(line));
        }),
        Array.join('\n'),
      );

      assert.strictEqual(unindent(`\n${indented}`), unindent(`\n${text}`));
    });
  });

  it.prop('keeps an interpolated value as it is', [Schema.String], ([value]) => {
    const text = unindent`
      <${value}>
    `;

    assert.strictEqual(text, `<${value}>`);
  });
});
