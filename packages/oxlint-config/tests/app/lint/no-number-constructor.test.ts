import { noNumberConstructor } from '#src/app/lint/no-number-constructor.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'numberConstructor',
};

/**
 * The diagnostic of the global `Number` handed on as a callback.
 */
const CALLBACK_ERROR = {
  messageId: 'numberCallback',
};

/**
 * The diagnostic of `new Number(…)`.
 */
const OBJECT_ERROR = {
  messageId: 'numberObject',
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
    {
      code: 'const sizes = lines.map(Number);',
      errors: [CALLBACK_ERROR],
      name: 'a callback of a method',
    },
    {
      code: "import { Option } from 'effect'; const size = Option.map(text, Number);",
      errors: [CALLBACK_ERROR],
      name: 'a callback of a function',
    },
    {
      code: 'const sizes = lines.map(globalThis.Number);',
      errors: [CALLBACK_ERROR],
      name: 'a callback through globalThis',
    },
    {
      code: 'const sizes = lines.map(Number as never);',
      errors: [CALLBACK_ERROR],
      name: 'a callback under as',
    },
    {
      code: 'const parser = new Parser(Number);',
      errors: [CALLBACK_ERROR],
      name: 'an argument of new',
    },
    {
      code: 'const size = new Number(text);',
      errors: [OBJECT_ERROR],
      name: 'a Number object',
    },
  ],
  valid: [
    "import { Number } from 'effect'; const sizes = lines.map(Number.parse);",
    "import { Number } from 'effect'; const sizes = Array.map(lines, Number);",
    'const sizes = lines.map(Number.isFinite);',
    "import { Match } from 'effect'; const isBoxed = Match.instanceOf(Number);",
    "import { Schema } from 'effect'; const BoxedNumber = Schema.instanceOf(Number);",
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
