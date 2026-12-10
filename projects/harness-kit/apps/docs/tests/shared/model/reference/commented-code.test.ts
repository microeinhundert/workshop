import { assert, describe, it } from '@effect/vitest';
import { documentOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';

import { commentedCode, commentLines } from '#src/shared/model/reference/commented-code.ts';
import { OPTIONS, TAGGED } from '#tests/helpers/json-schema-fixtures.ts';

/**
 * A description of 17 words of four letters, which fill a comment line at an indentation of four, then a span of code
 * that does not fit after them.
 */
const LONG_WORDS = 'word word word word word word word word word word word word word word word word word';

describe('commented-code', () => {
  describe('commentedCode', () => {
    it('writes TypeScript with bare keys in single quotes, a description above each property and short lists inline', () => {
      const code = commentedCode(
        {
          document: documentOf(OPTIONS),
          schema: OPTIONS,
          value: {
            name: "it's",
            tags: ['a', 'b'],
          },
        },
        {
          absent: 'omitted',
          language: 'ts',
        },
      );

      assert.strictEqual(code, "{\n  // The step's name.\n  name: 'it\\'s',\n  tags: ['a', 'b'],\n}");
    });

    it('writes JSON with comments with quoted keys and no comma after the last property, by the alternative its tag picks', () => {
      const code = commentedCode(
        {
          document: documentOf(TAGGED),
          schema: TAGGED,
          value: {
            kind: 'Deny',
            reason: 'No.',
          },
        },
        {
          absent: 'omitted',
          language: 'jsonc',
        },
      );

      assert.strictEqual(code, '{\n  "kind": "Deny",\n  // Why it is refused.\n  "reason": "No."\n}');
    });

    it('comments out the properties a value leaves out, each with its description and an example', () => {
      const code = commentedCode(
        {
          document: documentOf(OPTIONS),
          schema: OPTIONS,
          value: {
            name: 'lint',
          },
        },
        {
          absent: 'commented',
          language: 'ts',
        },
      );

      assert.include(code, '  // How many to keep; all of them when absent.\n  // count: 1,\n');
      assert.include(code, "  // labels: {\n  //   urgent: 'red',\n  // },\n");
    });
  });

  describe('commentLines', () => {
    it('wraps a description at 100 columns without breaking a span of inline code', () => {
      const lines = commentLines(`${LONG_WORDS} \`a span of code\` after`, '    ');

      assert.deepStrictEqual(lines, [`    // ${LONG_WORDS}`, '    // `a span of code` after']);
    });
  });
});
