import { Array, Function, HashSet, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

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
 * The helpers of `effect` that call their callback with more than the element: its index (`Effect.forEach(lines, f)`
 * calls `f(line, index)`), and for `Array.map` and `Chunk.forEach`, which hand on to the native method, the array too.
 * A helper whose callback must return a boolean, an `Option` or a `Result` is left out, since `Console.log` fails its
 * type check.
 */
const INDEXED_HELPERS: HashSet.HashSet<string> = HashSet.make(
  'Array.filter',
  'Array.filterMap',
  'Array.findFirst',
  'Array.findFirstIndex',
  'Array.findLast',
  'Array.findLastIndex',
  'Array.flatMap',
  'Array.forEach',
  'Array.map',
  'Array.partition',
  'Channel.map',
  'Channel.mapEffect',
  'Chunk.forEach',
  'Chunk.map',
  'Effect.filter',
  'Effect.forEach',
  'Effect.partition',
  'Effect.validate',
  'Iterable.filter',
  'Iterable.filterMap',
  'Iterable.flatMap',
  'Iterable.forEach',
  'Iterable.map',
  'Stream.map',
  'Stream.mapEffect',
);

/**
 * The methods of a native array that call their callback with the element, its index and the array.
 */
const INDEXED_METHODS: HashSet.HashSet<string> = HashSet.make('every', 'filter', 'find', 'findIndex', 'findLast', 'findLastIndex', 'flatMap', 'forEach', 'map', 'some');

/**
 * Whether a call hands each element and its index to its callback: a helper of `effect` that does, or a native array
 * method that does called on a value that is no reference to a module of `effect` (`Effect.map` and `Option.map` pass
 * the value alone).
 */
const passesIndex = (references: References, node: ESTree.CallExpression): boolean => {
  const path = referencePath(references, node.callee);

  if (Option.isSome(path)) {
    return HashSet.has(INDEXED_HELPERS, path.value);
  }

  const callee = unwrapParentheses(node.callee);

  return (
    callee.type === 'MemberExpression' &&
    Option.exists(memberName(callee), (name) => {
      return HashSet.has(INDEXED_METHODS, name);
    })
  );
};

/**
 * The first argument of a call that is a variadic function of `effect`, when the call also passes the index to it.
 */
const variadicCallback = (references: References, node: ESTree.CallExpression): Option.Option<string> => {
  if (!passesIndex(references, node)) {
    return Option.none();
  }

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
 * Rejects a variadic function of `effect` (`Console.log`, `Console.error`, `Effect.logInfo`, …) passed by name as the
 * callback of a helper that also passes the index: `Effect.forEach(lines, Console.log)` calls
 * `Console.log(line, index)`, which prints the index after every line. Write the arrow `(line) => Console.log(line)`.
 * The same holds for the data-last form (`Array.map(Console.log)`) and the native methods
 * (`lines.forEach(Console.log)`).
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
      description: 'Disallow passing a variadic function such as Console.log by name to a helper that also passes the index.',
    },
    messages: {
      variadicCallback:
        '`{{callback}}` takes any number of arguments, so the helper passes it the index too (and, for `Array.map` and the native methods, the array) and it prints them after every element. Wrap it in an arrow that forwards the element alone: `(line) => {{callback}}(line)`.',
    },
    type: 'problem',
  },
});
