import { Array, HashMap, HashSet, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { OPTIONAL_ARGUMENTS, VARIADIC_FUNCTIONS } from '../../shared/model/handed-on-functions.ts';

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
 * arrow `(line) => Console.log(line)`. A variadic constructor (`Array.make`, `Stream.make`) keeps the index as an
 * element instead, which the type of the result hides for a list of numbers. A function whose second argument may be
 * left out is rejected for the same reason: `Array.map(lines, Inspectable.toStringUnknown)` sets the indentation of
 * each line to its index.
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
      description:
        'Disallow passing by name a function that takes more than the value: a variadic one such as Console.log or Array.make, which prints or keeps every argument its caller passes it, or one whose second argument may be left out, such as Inspectable.toStringUnknown.',
    },
    messages: {
      optionalArgument:
        '`{{callback}}` takes {{setting}} as a second argument that may be left out, so a caller that passes more than the value (`Effect.forEach` and `Array.map` pass the index, directly or through a wrapper) sets it with every element. Wrap it in an arrow that forwards the value alone: `(value) => {{callback}}(value)`.',
      variadicCallback:
        '`{{callback}}` takes any number of arguments and uses them all, so a caller that passes more than the value (`Effect.forEach` passes the index, `Array.map` the array too, directly or through a wrapper) hands it those as well: a console prints them after every element, a constructor keeps them as elements. Wrap it in an arrow that forwards the value alone: `(value) => {{callback}}(value)`.',
    },
    type: 'problem',
  },
});
