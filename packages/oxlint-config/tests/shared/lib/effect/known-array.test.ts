import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { ARRAY_BY_LOCAL_EVIDENCE, ARRAY_BY_RESULT_TYPE, type ArrayStrictness, isKnownArray } from '#src/shared/lib/effect/known-array.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that reports the argument of each `probe(…)` call that is known to be an array under the given strictness.
 */
const reportsKnownArrays = (strictness: ArrayStrictness) => {
  return defineRule({
    create: (context) => {
      return {
        CallExpression: (node) => {
          const argument = Array.head(node.arguments);

          if (node.callee.type !== 'Identifier' || node.callee.name !== 'probe' || Option.isNone(argument)) {
            return;
          }

          if (isKnownArray(context.sourceCode, argument.value, strictness)) {
            context.report({
              messageId: 'array',
              node: argument.value,
            });
          }
        },
      };
    },
    meta: {
      messages: {
        array: 'known array',
      },
      type: 'suggestion',
    },
  });
};

/**
 * The diagnostic of an argument known to be an array.
 */
const KNOWN = {
  messageId: 'array',
};

ruleTester.run('known-array by local evidence', reportsKnownArrays(ARRAY_BY_LOCAL_EVIDENCE), {
  invalid: [
    {
      code: 'probe([1, 2]);',
      errors: [KNOWN],
      name: 'an array literal',
    },
    {
      code: 'probe(Object.keys(record));',
      errors: [KNOWN],
      name: 'a global array builder',
    },
    {
      code: 'probe(line.split(","));',
      errors: [KNOWN],
      name: 'split on any receiver',
    },
    {
      code: 'const items = [1];\nprobe(items.map(String));',
      errors: [KNOWN],
      name: 'an array method on a known array',
    },
    {
      code: 'const items = [1];\nconst copy = items.concat(2);\nprobe(copy);',
      errors: [KNOWN],
      name: 'a const bound to an array method on a known array',
    },
    {
      code: 'const run = (items: readonly string[]) => probe(items);',
      errors: [KNOWN],
      name: 'a parameter annotated as an array',
    },
    {
      code: 'const run = ({ arguments: args }) => probe(args);',
      errors: [KNOWN],
      name: 'a destructured ESTree array property',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.drop(words, 1));",
      errors: [KNOWN],
      name: 'an Array function of effect',
    },
    {
      code: "import { Array, pipe } from 'effect';\nconst rest = pipe(words, Array.drop(2));\nprobe(rest);",
      errors: [KNOWN],
      name: 'a const bound to a pipe ending in an Array step',
    },
  ],
  valid: [
    {
      code: 'probe(items.map(String));',
      name: 'an array method on an unknown receiver',
    },
    {
      code: 'const run = (items: string) => probe(items);',
      name: 'a parameter annotated as another type',
    },
    {
      code: 'let items = [1];\nitems = 2;\nprobe(items);',
      name: 'a reassigned binding',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.headNonEmpty(words));",
      name: 'an Array function of effect that returns an element, which may be a string',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.max(words, Order.String));",
      name: 'an Array function of effect that picks an element',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.groupBy(words, initial));",
      name: 'an Array function of effect that returns a record',
    },
    {
      code: "import { Array } from 'effect';\nArray.map(entries, ([key, group]) => probe(group));",
      name: 'a parameter a callback destructures, whose type only the list it walks shows',
    },
  ],
});

ruleTester.run('known-array by result type', reportsKnownArrays(ARRAY_BY_RESULT_TYPE), {
  invalid: [
    {
      code: "import { Array } from 'effect';\nprobe(Array.Array.from(words));",
      errors: [KNOWN],
      name: "a builder of the global Array, through Effect's Array module",
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.drop(words, 1));",
      errors: [KNOWN],
      name: 'an Array function of effect',
    },
    {
      code: "import { Array, pipe } from 'effect';\nprobe(pipe(words, Array.drop(2)));",
      errors: [KNOWN],
      name: 'a pipe ending in an Array step',
    },
    {
      code: 'probe(line.split(","));',
      errors: [KNOWN],
      name: 'split',
    },
    {
      code: 'probe(items.filter(isVisible));',
      errors: [KNOWN],
      name: 'a method that returns an array on an unknown receiver',
    },
    {
      code: 'const visible = items.filter(isVisible).map(toName);\nprobe(visible);',
      errors: [KNOWN],
      name: 'a const bound to chained methods',
    },
    {
      code: 'probe([1, 2].concat(more));',
      errors: [KNOWN],
      name: 'concat on an array literal',
    },
    {
      code: 'const pair = [1, 2];\nprobe(pair.slice(1));',
      errors: [KNOWN],
      name: 'slice on a const bound to a literal',
    },
    {
      code: 'const pair = [1, 2];\nconst same = pair;\nconst again = same;\nprobe(again.slice(1));',
      errors: [KNOWN],
      name: 'slice on a const reached through two aliases',
    },
  ],
  valid: [
    {
      code: "import { Array } from 'effect';\nprobe(Array.Array.isArray(words));",
      name: "a static of the global Array that gives no array, through Effect's Array module",
    },
    {
      code: 'probe([1, 2]);',
      name: 'an array literal, which reads like a tuple',
    },
    {
      code: 'const pair = [1, 2];\nprobe(pair);',
      name: 'a const bound to an array literal',
    },
    {
      code: 'const run = (items: string[]) => probe(items);',
      name: 'an annotated parameter',
    },
    {
      code: 'probe(value.slice(1));',
      name: 'slice on an unknown receiver, which may be a string',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.splitAt(words, 1));",
      name: 'an Array function that returns a tuple',
    },
    {
      code: "import { Option } from 'effect';\nprobe(Option.map(found, toName));",
      name: 'a map of effect',
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.reduce(words, [0, 0], add));",
      name: "a reduce of effect, which returns its initial value's type",
    },
    {
      code: "import { Array } from 'effect';\nprobe(Array.join(words, ', '));",
      name: 'a join of effect, which returns a string',
    },
  ],
});
