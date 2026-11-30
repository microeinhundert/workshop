import { noNumberConstructor } from '#src/app/lint/no-number-constructor.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'numberConstructor',
};

ruleTester.run('studio/no-number-constructor', noNumberConstructor, {
  invalid: [
    {
      code: 'const size = Number(text);',
      errors: [ERROR],
      name: 'a variable',
    },
    {
      code: "const size = Number('42');",
      errors: [ERROR],
      name: 'a string literal',
    },
    {
      code: 'const size = Number(`42`);',
      errors: [ERROR],
      name: 'a template literal',
    },
    {
      code: 'const size = globalThis.Number(text);',
      errors: [ERROR],
      name: 'through globalThis',
    },
    {
      code: 'const size = Number(columns[0]);',
      errors: [ERROR],
      name: 'a member of an array',
    },
    {
      code: 'const Parse = Number; const size = Parse(text);',
      errors: [ERROR],
      name: 'a const alias',
    },
  ],
  valid: [
    'const sizes = lines.map(Number);',
    "import { Number } from 'effect'; const size = Number.parse(text);",
    "import { Number } from 'effect'; const size = Number(text);",
    'const flag = Number(true);',
    'const wide = Number(10n);',
    'const zero = Number();',
    'const size = Number(...values);',
    'const size = Number(text, radix);',
    'const finite = Number.isFinite(size);',
    'function build(Number: (text: string) => number) { return Number(text); }',
  ],
});
