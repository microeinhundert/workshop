import { Array, HashMap, HashSet, Option, pipe } from 'effect';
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
 * The functions of `effect` whose second argument may be left out and whose type takes the index a caller such as
 * `Array.map` hands them there, each with what that argument sets. A function whose options are an object is none of
 * them, since the type checker refuses an index there.
 */
const OPTIONAL_ARGUMENTS: HashMap.HashMap<string, string> = HashMap.make(
  ['BigDecimal.ceil', 'the scale it rounds to'],
  ['BigDecimal.floor', 'the scale it rounds to'],
  ['BigDecimal.truncate', 'the scale it rounds to'],
  ['Channel.fromIterableArray', 'the size of its chunks'],
  ['Channel.fromIteratorArray', 'the size of its chunks'],
  ['Console.dir', 'the options of its print'],
  ['Cron.next', 'the time it counts from'],
  ['Cron.prev', 'the time it counts from'],
  ['Cron.sequence', 'the time it counts from'],
  ['Inspectable.toStringUnknown', 'the whitespace of its JSON'],
  ['Iterable.range', 'the end of its range'],
  ['Schedule.exponential', 'the factor its delay grows by'],
  ['Stream.fromIteratorSucceed', 'the size of its chunks'],
);

/**
 * The first argument of a call that is one of the {@link VARIADIC_FUNCTIONS} passed by name.
 */
const variadicCallback = (passed: readonly string[]): Option.Option<string> => {
  return Array.findFirst(passed, (path) => {
    return HashSet.has(VARIADIC_FUNCTIONS, path);
  });
};

/**
 * The first argument of a call that is one of the {@link OPTIONAL_ARGUMENTS} passed by name, with what its second
 * argument sets.
 */
const optionalCallback = (passed: readonly string[]) => {
  return Array.findFirst(passed, (callback) => {
    return Option.map(HashMap.get(OPTIONAL_ARGUMENTS, callback), (setting) => {
      return {
        callback,
        setting,
      };
    });
  });
};

/**
 * The functions of `effect` a call is given by name.
 */
const passedFunctions = (references: References, node: ESTree.CallExpression): readonly string[] => {
  return pipe(
    Array.map(node.arguments, (argument) => {
      return referencePath(references, argument);
    }),
    Array.getSomes,
  );
};

/**
 * Rejects a variadic function of `effect` (`Console.log`, `Console.error`, `Effect.logInfo`, …) passed by name to any
 * call: `Effect.forEach(lines, Console.log)` calls `Console.log(line, index)`, which prints the index after every line,
 * and a call that passes one value today (`Effect.flatMap`, a `pipe` step, a wrapper whose parameter type hides that it
 * hands the callback to `Effect.forEach`) reads the same, so no reader or type checker tells them apart. Write the
 * arrow `(line) => Console.log(line)`. A function whose second argument may be left out is rejected for the same
 * reason: `Array.map(lines, Inspectable.toStringUnknown)` sets the indentation of each line to its index.
 */
export const noVariadicCallback = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const passed = passedFunctions(references, node);
        const variadic = variadicCallback(passed);
        const optional = optionalCallback(passed);

        if (Option.isSome(variadic)) {
          context.report({
            data: {
              callback: variadic.value,
            },
            messageId: 'variadicCallback',
            node,
          });
        }

        if (Option.isSome(optional)) {
          context.report({
            data: optional.value,
            messageId: 'optionalArgument',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow passing by name a function that takes more than the value: a variadic one such as Console.log, which prints every argument its caller passes it, or one whose second argument may be left out, such as Inspectable.toStringUnknown.',
    },
    messages: {
      optionalArgument:
        '`{{callback}}` takes {{setting}} as a second argument that may be left out, so a caller that passes more than the value (`Effect.forEach` and `Array.map` pass the index, directly or through a wrapper) sets it with every element. Wrap it in an arrow that forwards the value alone: `(value) => {{callback}}(value)`.',
      variadicCallback:
        '`{{callback}}` takes any number of arguments and prints them all, so a caller that passes more than the value (`Effect.forEach` passes the index, `Array.map` the array too, directly or through a wrapper) prints them after every element. Wrap it in an arrow that forwards the value alone: `(line) => {{callback}}(line)`.',
    },
    type: 'problem',
  },
});
