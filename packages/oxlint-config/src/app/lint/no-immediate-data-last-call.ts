import { Array, Function, HashMap, HashSet, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { CONFIGURED_DUALS, DUAL_THRESHOLDS } from '../../shared/lib/effect-helpers.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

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
 * Whether a call is itself the callee of another call, as `Option.containsWith(equivalence)(a)` is of
 * `Option.containsWith(equivalence)(a)(self)`.
 */
const isCalled = (node: ESTree.CallExpression): boolean => {
  return node.parent.type === 'CallExpression' && node.parent.callee === node;
};

/**
 * The diagnostic for the helper a call applies on the spot.
 */
const messageIdFor = (helper: string, node: ESTree.CallExpression): string => {
  if (HashSet.has(CONFIGURED_DUALS, helper) && isCalled(node)) {
    return 'configured';
  }

  if (HashMap.has(DUAL_THRESHOLDS, helper)) {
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
  return pipe(path, String.split('.'), Array.headNonEmpty);
};

/**
 * Whether a call to a helper already passes the data of a known `dual`.
 */
const passesData = (path: string, argumentCount: number): boolean => {
  return pipe(
    HashMap.get(DUAL_THRESHOLDS, path),
    Option.exists((arity) => {
      return argumentCount >= arity;
    }),
  );
};

/**
 * Whether applying a helper on the spot is a mistake: it is a helper of an Effect data module, and not one that takes
 * its configuration first and returns a `dual` (`CONFIGURED_DUALS`) whose result the call passes its data to.
 */
const isDataLast = (path: string, node: ESTree.CallExpression): boolean => {
  if (HashSet.has(CONFIGURED_DUALS, path) && !isCalled(node)) {
    return false;
  }

  return HashSet.has(DATA_MODULES, moduleOf(path));
};

/**
 * The data-module helper a call's callee is itself a call to, such as `String.endsWith` of
 * `String.endsWith('.ts')(file)`, unless that inner call passes the data of a known `dual` already.
 */
const appliedHelper = (node: ESTree.CallExpression, references: References): Option.Option<string> => {
  const inner = Option.liftPredicate(node.callee, (callee): callee is ESTree.CallExpression => {
    return callee.type === 'CallExpression';
  });

  return inner.pipe(
    Option.flatMap((call) => {
      return Option.map(referencePath(references, call.callee), (path) => {
        return {
          argumentCount: call.arguments.length,
          path,
        };
      });
    }),
    Option.filter(({ argumentCount, path }) => {
      return isDataLast(path, node) && !passesData(path, argumentCount);
    }),
    Option.map(({ path }) => {
      return path;
    }),
  );
};

/**
 * Rejects a data-last helper of an Effect data module applied on the spot, such as `String.endsWith('.ts')(file)`: the
 * helper builds a function only to call it once; write `pipe(file, String.endsWith('.ts'))`. A `dual` called with its
 * data (`Option.getOrElse(maybe, f)(…)`) is not applied on the spot, whatever function it returns, and neither is a
 * helper that takes its configuration first and returns a `dual` (`CONFIGURED_DUALS`, such as
 * `Option.containsWith(equivalence)(self, a)`), unless the call is itself called again
 * (`Option.containsWith(equivalence)(a)(self)`). The data-last form stays where a function value is needed (an
 * argument, a `pipe` step, a variable). Builders of other modules (`Effect.fn('name')(…)`, `Context.Service<…>()(…)`)
 * are not data helpers and pass.
 */
export const noImmediateDataLastCall = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Option.match(appliedHelper(node, references), {
          onNone: Function.constVoid,
          onSome: (helper) => {
            context.report({
              data: {
                helper,
              },
              messageId: messageIdFor(helper, node),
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
      configured: '`{{helper}}` takes its configuration first and returns a dual, which is applied again on the spot; write `pipe(self, {{helper}}(config)(value))` or call the dual with its data first, such as `{{helper}}(config)(self, value)`.',
      dataFirst: '`{{helper}}` is applied on the spot; write `pipe(value, {{helper}}(…))` or call it with the data first, such as `{{helper}}(value, …)`.',
      hoist: '`{{helper}}` builds a function that is applied on the spot; hoist the built function to a module-level constant and call that.',
      pipe: '`{{helper}}` is applied on the spot; write `pipe(value, {{helper}}(…))`.',
    },
    type: 'suggestion',
  },
});
