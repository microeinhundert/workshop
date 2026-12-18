import { Array, Function, HashSet, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The functions of `effect` that take any number of arguments and print or log all of them: `Console.log(line, 0)`
 * prints the index too.
 */
const VARIADIC_FUNCTIONS: HashSet.HashSet<string> = HashSet.make(
  'Console.assert',
  'Console.debug',
  'Console.dirxml',
  'Console.error',
  'Console.info',
  'Console.log',
  'Console.timeLog',
  'Console.trace',
  'Console.warn',
  'Effect.log',
  'Effect.logDebug',
  'Effect.logError',
  'Effect.logFatal',
  'Effect.logInfo',
  'Effect.logTrace',
  'Effect.logWarning',
);

/**
 * The first argument of a call that is a variadic function of `effect` passed by name.
 */
const variadicCallback = (references: References, node: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    node.arguments,
    Array.flatMap((argument) => {
      return pipe(
        referencePath(references, argument),
        Option.filter((path) => {
          return HashSet.has(VARIADIC_FUNCTIONS, path);
        }),
        Option.toArray,
      );
    }),
    Array.head,
  );
};

/**
 * Rejects a variadic function of `effect` (`Console.log`, `Console.error`, `Effect.logInfo`, …) passed by name to any
 * call: `Effect.forEach(lines, Console.log)` calls `Console.log(line, index)`, which prints the index after every line,
 * and a call that passes one value today (`Effect.flatMap`, a `pipe` step, a wrapper whose parameter type hides that
 * it hands the callback to `Effect.forEach`) reads the same, so no reader or type checker tells them apart. Write the
 * arrow `(line) => Console.log(line)`.
 */
export const noVariadicCallback = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Option.match(variadicCallback(references, node), {
          onNone: Function.constVoid,
          onSome: (callback) => {
            context.report({
              data: {
                callback,
              },
              messageId: 'variadicCallback',
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow passing a variadic function such as Console.log by name, which prints every argument its caller passes it.',
    },
    messages: {
      variadicCallback:
        '`{{callback}}` takes any number of arguments and prints them all, so a caller that passes more than the value (`Effect.forEach` passes the index, `Array.map` the array too, directly or through a wrapper) prints them after every element. Wrap it in an arrow that forwards the value alone: `(line) => {{callback}}(line)`.',
    },
    type: 'problem',
  },
});
