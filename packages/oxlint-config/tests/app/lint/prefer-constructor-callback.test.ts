import { preferConstructorCallback } from '#src/app/lint/prefer-constructor-callback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'constructorCallback',
};

ruleTester.run('house/prefer-constructor-callback', preferConstructorCallback, {
  invalid: [
    {
      code: 'const texts = Array.map(sizes, (size) => String.String(size));',
      errors: [
        {
          message: 'This function only calls `String.String`. Pass `String.String` itself.',
        },
      ],
      name: 'an expression body',
      output: 'const texts = Array.map(sizes, String.String);',
    },
    {
      code: 'const texts = Array.map(sizes, (size) => { return String.String(size); });',
      errors: [ERROR],
      name: 'a block that returns the call',
      output: 'const texts = Array.map(sizes, String.String);',
    },
    {
      code: 'const textsOf = Array.map((size: number) => String.String(size));',
      errors: [
        {
          message:
            'This function only calls `String.String`. Pass `String.String` itself, which takes any value: where the annotation of the parameter is all that gives the input its type, declare the type of the function where it stands (`readonly format: (size: number) => string = String.String`).',
        },
      ],
      name: 'an annotated parameter, without a fix: the constructor takes any value, and the annotation may be the only source of the type',
      output: null,
    },
    {
      code: "import { Array, String as Text } from 'effect'; const texts = Array.map(sizes, (size) => Text.String(size));",
      errors: [ERROR],
      name: 'an import under another name',
      output: "import { Array, String as Text } from 'effect'; const texts = Array.map(sizes, Text.String);",
    },
    {
      code: 'const text = Option.match(size, { onNone: absent, onSome: (count) => BigInt.BigInt(count) });',
      errors: [ERROR],
      name: 'a handler of an options object, of another constructor',
      output: 'const text = Option.match(size, { onNone: absent, onSome: BigInt.BigInt });',
    },
  ],
  valid: [
    'const texts = Array.map(sizes, String.String);',
    {
      code: 'const textOf = (size: number) => String.String(size);',
      name: 'a function with a name of its own, which `house/no-thin-wrapper` reports',
    },
    {
      code: "import { Array } from 'effect'; const texts = Array.map(sizes, (size) => String(size));",
      name: 'the bare global, which `unicorn/prefer-native-coercion-functions` reports',
    },
    {
      code: 'const texts = Array.map(sizes, (size) => String.String(size.width));',
      name: 'a part of the parameter',
    },
    {
      code: 'const texts = Array.map(sizes, (size) => String.String(width));',
      name: 'another value',
    },
    {
      code: 'const text = describe((size?: number) => String.String(size)); const other = describe((size?) => String.String(size));',
      name: 'a parameter that may be left out, for which the constructor alone gives another value',
    },
    {
      code: 'const texts = Array.map(sizes, (size, index) => String.String(index));',
      name: 'a second parameter',
    },
    {
      code: 'const numbers = Array.map(texts, (text) => Number.Number.parseInt(text));',
      name: 'a static of a constructor',
    },
    {
      code: 'const texts = Array.map(names, (name) => String.trim(name));',
      name: 'a function of the module',
    },
    {
      code: "import { String } from 'other'; const texts = Array.map(sizes, (size) => String.String(size));",
      name: 'a function of another package',
    },
  ],
});
