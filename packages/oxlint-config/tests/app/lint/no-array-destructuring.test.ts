import { noArrayDestructuring } from '#src/app/lint/no-array-destructuring.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'destructure',
};

ruleTester.run('studio/no-array-destructuring', noArrayDestructuring, {
  invalid: [
    {
      code: 'const [first] = node.arguments;',
      errors: [ERROR],
    },
    {
      code: 'const [first, second] = (node.params);',
      errors: [ERROR],
    },
    {
      code: 'const [first, ...rest] = parts.items;',
      errors: [ERROR],
    },
    {
      code: 'const [argument] = capture.typeArguments?.params ?? [];',
      errors: [ERROR],
    },
    {
      code: 'const [red = 0, green = 0] = pixelAt(pixels, 1, 1);',
      errors: [ERROR],
    },
    {
      code: 'const choose = ([first = 0]) => first;',
      errors: [ERROR],
    },
  ],
  valid: [
    'const [width, height] = size;',
    'const callArguments = node.arguments;\nif (Predicate.isTupleOf(callArguments, 1)) {\n  const [argument] = callArguments;\n}',
    'const [width, height] = measure(image);',
    'const run = function* () { const [stdout, stderr] = yield* Effect.all([a, b]); };',
    'const [first] = node.arguments as readonly [Foo];',
    'const [first] = [one, two];',
    'const [name, value] = pair ?? fallback;',
    'const first = Array.head(node.arguments);',
    'const { first } = node.arguments;',
    'const lookup = ([name, value]) => name;',
    'const [, second] = pair;',
  ],
});
