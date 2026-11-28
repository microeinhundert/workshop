import { Array, Function, HashMap, HashSet, Option, pipe, String } from 'effect';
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
 * The helpers defined with `dual` that this rule has met (`node_modules/effect/src/String.ts`, `Predicate.ts`, `Option.ts`;
 * not every dual of those modules), which also take the data first, with the number of arguments of the data-first call. A call that passes that many arguments already
 * holds the data, so a function it returns is not a data-last helper applied on the spot (`Option.getOrElse(scripted, f)(…)`).
 */
export const DUAL_ARITIES: HashMap.HashMap<string, number> = HashMap.make(
  ['Option.flatMap', 2],
  ['Option.getOrElse', 2],
  ['Option.map', 2],
  ['Predicate.isTagged', 2],
  ['String.at', 2],
  ['String.charAt', 2],
  ['String.charCodeAt', 2],
  ['String.codePointAt', 2],
  ['String.concat', 2],
  ['String.search', 2],
  ['String.split', 2],
  ['String.stripMarginWith', 2],
  ['String.takeLeft', 2],
  ['String.takeRight', 2],
);

/**
 * The constructors that return a function by design, which a module builds once.
 */
export const FUNCTION_CONSTRUCTORS: HashSet.HashSet<string> = HashSet.make(
  'Array.makeEquivalence',
  'Array.makeOrder',
  'Equivalence.Array',
  'Equivalence.Tuple',
  'Order.Array',
  'Order.Tuple',
  'Record.makeEquivalence',
  'Tuple.makeEquivalence',
  'Tuple.makeOrder',
);

/**
 * The diagnostic for the helper a call applies on the spot.
 */
const messageIdFor = (helper: string): string => {
  if (HashMap.has(DUAL_ARITIES, helper)) {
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
 * Whether a call to a helper already passes the data of a known `dual`.
 */
const passesData = (path: string, argumentCount: number): boolean => {
  return pipe(
    HashMap.get(DUAL_ARITIES, path),
    Option.exists((arity) => {
      return argumentCount >= arity;
    }),
  );
};

/**
 * The data-module helper a call's callee is itself a call to, such as `String.endsWith` of `String.endsWith('.ts')(file)`,
 * unless that inner call passes the data of a known `dual` already.
 */
const appliedHelper = (node: ESTree.CallExpression, imports: PackageImports): Option.Option<string> => {
  const inner = Option.liftPredicate(node.callee, (callee): callee is ESTree.CallExpression => {
    return callee.type === 'CallExpression';
  });

  return inner.pipe(
    Option.flatMap((call) => {
      return Option.map(importedPath(imports, call.callee), (path) => {
        return {
          argumentCount: call.arguments.length,
          path,
        };
      });
    }),
    Option.filter(({ argumentCount, path }) => {
      return HashSet.has(DATA_MODULES, moduleOf(path)) && !passesData(path, argumentCount);
    }),
    Option.map(({ path }) => {
      return path;
    }),
  );
};

/**
 * Rejects a data-last helper of an Effect data module applied on the spot, such as `String.endsWith('.ts')(file)`: the
 * helper builds a function only to call it once; write `pipe(file, String.endsWith('.ts'))`. A `dual` called with its data
 * (`Option.getOrElse(maybe, f)(…)`) is not applied on the spot, whatever function it returns. The data-last form stays where a function value is needed (an argument,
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
      dataFirst: '`{{helper}}` is applied on the spot; write `pipe(value, {{helper}}(…))` or call it with the data first, such as `{{helper}}(value, …)`.',
      hoist: '`{{helper}}` builds a function that is applied on the spot; hoist the built function to a module-level constant and call that.',
      pipe: '`{{helper}}` is applied on the spot; write `pipe(value, {{helper}}(…))`.',
    },
    type: 'suggestion',
  },
});
