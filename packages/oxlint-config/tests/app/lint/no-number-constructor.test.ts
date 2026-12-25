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

ruleTester.run('house/no-number-constructor', noNumberConstructor, {
  invalid: [
    {
      code: 'const size = Number(text);',
      errors: [
        {
          message:
            '`Number(text)` returns `0` for empty or blank text and `NaN` for other text that is no number. Read the text with a schema that checks it first: `Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`. Text a pattern has matched already is `Number.parse(text)` of `effect`, an `Option`; on any other text `Number.parse` reads `0x10` as 16 and `Infinity` as a number, as `Number` does. A byte count such as `File.Info.size` is a `ByteSize`: convert it with `ByteSize.toNumber`, or `ByteSize.toNumberUnsafe` once `ByteSize.min` has bounded it.',
        },
      ],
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
      code: "import { Number } from 'effect'; const size = Number.Number(text);",
      errors: [ERROR],
      name: "through the constructor Effect's module exports",
    },
    {
      code: "import { Array, Number } from 'effect'; const sizes = Array.map(lines, Number.Number);",
      errors: [CALLBACK_ERROR],
      name: "the constructor Effect's module exports as a callback",
    },
    {
      code: "import { Number } from 'effect'; const size = new Number.Number(text);",
      errors: [
        {
          messageId: 'numberObject',
        },
      ],
      name: "a Number object of the constructor Effect's module exports",
    },
    {
      code: 'const size = Number(columns[0]);',
      errors: [ERROR],
      name: 'a member of an array',
    },
    {
      code: 'const sizes = lines.map(Number);',
      errors: [
        {
          message:
            '`Number` as a callback turns empty or blank text into `0` and other text that is no number into `NaN`. Decode each text with a schema that checks it first, built once (`Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`), or pass `Number.parse` of `effect` where a pattern has matched the text already.',
        },
      ],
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
      errors: [
        {
          message:
            '`new Number(text)` makes an object, which is no number primitive, and reads empty or blank text as `0`. Read the text with a schema that checks it first: `Schema.decodeOption(Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString)))`.',
        },
      ],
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
    "import { Number } from 'effect'; const red = Number.Number.parseInt(digits, 16);",
    'const flag = Number(true);',
    'const wide = Number(10n);',
    'const zero = Number();',
    'const size = Number(...values);',
    'const size = Number(text, radix);',
    'const finite = Number.isFinite(size);',
    'function build(Number: (text: string) => number) { return Number(text); }',
  ],
});
