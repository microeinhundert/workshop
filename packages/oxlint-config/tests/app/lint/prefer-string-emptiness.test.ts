import { preferStringEmptiness } from '#src/app/lint/prefer-string-emptiness.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a comparison that tests for the empty string.
 */
const EMPTY = {
  messageId: 'isEmpty',
};

/**
 * The diagnostic of a comparison that tests for a string that is not empty.
 */
const NON_EMPTY = {
  messageId: 'isNonEmpty',
};

ruleTester.run('house/prefer-string-emptiness', preferStringEmptiness, {
  invalid: [
    {
      code: "const blank = value === '';",
      errors: [EMPTY],
      name: 'strict equality with the empty string',
    },
    {
      code: "const filled = value !== '';",
      errors: [NON_EMPTY],
      name: 'strict inequality with the empty string',
    },
    {
      code: "const blank = '' === value;",
      errors: [EMPTY],
      name: 'the empty string on the left',
    },
    {
      code: 'const filled = value !== ``;',
      errors: [NON_EMPTY],
      name: 'an empty template literal',
    },
    {
      code: "const blank = value == '';",
      errors: [EMPTY],
      name: 'loose equality',
    },
    {
      code: "const words = Array.filter(parts, (word) => { return word !== ''; });",
      errors: [NON_EMPTY],
      name: 'a filter callback, where String.isNonEmpty is the whole callback',
    },
    {
      code: "const empty = node.quasis.every((quasi) => quasi.value.raw === '');",
      errors: [EMPTY],
      name: 'a member read compared with the empty string',
    },
    {
      code: "const filled = '' !== value;",
      errors: [NON_EMPTY],
      name: 'the empty string on the left of an inequality',
    },
    {
      code: "const filled = value != '';",
      errors: [NON_EMPTY],
      name: 'loose inequality',
    },
  ],
  valid: [
    'const blank = String.isEmpty(value);',
    'const words = Array.filter(parts, String.isNonEmpty);',
    "const same = value === 'x';",
    "const joined = Array.join(words, '');",
    "const empty = value === ' ';",
    'const tagged = value === `${prefix}`;',
    "const text = value || '';",
  ],
});
