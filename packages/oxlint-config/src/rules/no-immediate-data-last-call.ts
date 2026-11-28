import { Array, Function, HashSet, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath, packageImports, type PackageImports } from '../shared/module-imports.ts';

/**
 * The Effect data modules, whose helpers are data-last: `String.endsWith('.ts')` returns the function that tests a
 * string. A module that is not listed (`Effect`, `Match`, `Context`, `Schema`) holds builders whose first call returns
 * a function by design (`Effect.fn('name')(…)`), so a call applied on the spot is how they are written.
 */
export const DATA_MODULES: HashSet.HashSet<string> = HashSet.make(
  'Array',
  'BigInt',
  'Boolean',
  'Chunk',
  'DateTime',
  'Duration',
  'Equivalence',
  'HashMap',
  'HashSet',
  'Iterable',
  'Number',
  'Option',
  'Order',
  'Predicate',
  'Record',
  'Result',
  'String',
  'Struct',
  'Tuple',
);

/**
 * The `String` helpers whose body is the native method call and nothing else (`node_modules/effect/src/String.ts`), so
 * the native method on the string gives the same result. `repeat` (which normalizes its count), `indexOf` and
 * `lastIndexOf` (which return an `Option`) and `match` (which returns an `Option`) are not here.
 */
export const NATIVE_STRING_HELPERS: HashSet.HashSet<string> = HashSet.make(
  'String.endsWith',
  'String.includes',
  'String.normalize',
  'String.padEnd',
  'String.padStart',
  'String.replace',
  'String.replaceAll',
  'String.slice',
  'String.startsWith',
  'String.substring',
  'String.toLocaleLowerCase',
  'String.toLocaleUpperCase',
);

/**
 * The helpers defined with `dual` (`node_modules/effect/src/String.ts`, `Predicate.ts`), which also take the data first.
 */
export const DUAL_HELPERS: HashSet.HashSet<string> = HashSet.make(
  'Predicate.isTagged',
  'String.at',
  'String.charAt',
  'String.charCodeAt',
  'String.codePointAt',
  'String.concat',
  'String.search',
  'String.split',
  'String.stripMarginWith',
  'String.takeLeft',
  'String.takeRight',
);

/**
 * The constructors that return a function by design, which a module builds once.
 */
export const FUNCTION_CONSTRUCTORS: HashSet.HashSet<string> = HashSet.make('Array.makeEquivalence', 'Array.makeOrder', 'Record.makeEquivalence', 'Tuple.makeEquivalence', 'Tuple.makeOrder');

/**
 * The diagnostic for the helper a call applies on the spot.
 */
const messageIdFor = (helper: string): string => {
  if (HashSet.has(NATIVE_STRING_HELPERS, helper)) {
    return 'nativeMethod';
  }

  if (HashSet.has(DUAL_HELPERS, helper)) {
    return 'dataFirst';
  }

  if (HashSet.has(FUNCTION_CONSTRUCTORS, helper)) {
    return 'hoist';
  }

  return 'pipe';
};

/**
 * The module an imported path starts in, as `String` for `String.endsWith`.
 */
const moduleOf = (path: string): string => {
  return pipe(
    path,
    String.split('.'),
    Array.head,
    Option.getOrElse(() => {
      return path;
    }),
  );
};

/**
 * The data-module helper a call's callee is itself a call to, such as `String.endsWith` of `String.endsWith('.ts')(file)`.
 */
const appliedHelper = (node: ESTree.CallExpression, imports: PackageImports): Option.Option<string> => {
  const inner = Option.liftPredicate(node.callee, (callee): callee is ESTree.CallExpression => {
    return callee.type === 'CallExpression';
  });

  return inner.pipe(
    Option.flatMap((call) => {
      return importedPath(imports, call.callee);
    }),
    Option.filter((path) => {
      return HashSet.has(DATA_MODULES, moduleOf(path));
    }),
  );
};

/**
 * Rejects a data-last helper of an Effect data module applied on the spot, such as `String.endsWith('.ts')(file)`: the
 * helper builds a function only to call it once. The data-last form stays where a function value is needed (an argument,
 * a `pipe` step, a variable). Builders of other modules (`Effect.fn('name')(…)`, `Context.Service<…>()(…)`) are not data
 * helpers and pass.
 */
export const noImmediateDataLastCall = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, 'effect');

    return {
      CallExpression: (node) => {
        Option.match(appliedHelper(node, imports), {
          onNone: Function.constVoid,
          onSome: (helper) => {
            context.report({
              data: {
                helper,
              },
              messageId: messageIdFor(helper),
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow applying a data-last helper of an Effect data module on the spot.',
    },
    messages: {
      dataFirst: '`{{helper}}` is applied on the spot; call it with the data first, such as `Predicate.isTagged(value, tag)`.',
      hoist: '`{{helper}}` builds a function that is applied on the spot; hoist the built function to a module-level constant and call that.',
      nativeMethod: '`{{helper}}` is applied on the spot; call the native method on the string instead, such as `file.endsWith(suffix)`.',
      pipe: '`{{helper}}` is applied on the spot; write `pipe(value, {{helper}}(…))`, or call it with the data first when it is a `dual`.',
    },
    type: 'suggestion',
  },
});
