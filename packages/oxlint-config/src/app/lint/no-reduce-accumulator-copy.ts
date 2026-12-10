import { Array, Option, pipe, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type FunctionLike, isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { containsNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The Effect functions that return a copy of their first argument, by the number of arguments of their data-first form.
 */
const EFFECT_COPIERS: {
  readonly [key: string]: number;
} = {
  'Array.append': 2,
  'Array.appendAll': 2,
  'Array.prepend': 2,
  'Array.prependAll': 2,
  'Record.set': 3,
  'Struct.assign': 2,
};

/**
 * The paths of the Effect reducers.
 */
const EFFECT_REDUCERS = ['Array.reduce', 'Array.reduceRight'];

/**
 * The expression a member chain starts from: `walk` for `walk.links.items`.
 */
const memberRoot = (node: ESTree.Node): ESTree.Node => {
  const expression = unwrapSyntax(node);

  if (isNodeOfType('MemberExpression')(expression)) {
    return memberRoot(expression.object);
  }

  return expression;
};

/**
 * Whether a function is written in place as the first argument of `items.reduce(…)`, or the last of
 * `Array.reduce(items, init, …)` or the data-last `Array.reduce(init, …)`.
 */
const isInlineReducer = (references: References, reducer: ESTree.Node): boolean => {
  return pipe(
    Option.fromNullishOr(reducer.parent),
    Option.filter(isNodeOfType('CallExpression')),
    Option.filter(({ arguments: passed }) => {
      return containsNode(Array.head(passed), reducer) || containsNode(Array.last(passed), reducer);
    }),
    Option.exists(({ callee }) => {
      const written = unwrapSyntax(callee);

      if (isNodeOfType('MemberExpression')(written) && (isMemberNamed(written, 'reduce') || isMemberNamed(written, 'reduceRight'))) {
        return true;
      }

      return Option.exists(referencePath(references, written), (path) => {
        return Array.contains(EFFECT_REDUCERS, path);
      });
    }),
  );
};

/**
 * The function around a node when it is an inline reducer.
 */
const enclosingReducer = (references: References, node: ESTree.Node): Option.Option<FunctionLike> => {
  return pipe(
    Option.fromNullishOr(node.parent),
    Option.flatMap((parent) => {
      if (!isFunctionLike(parent)) {
        return enclosingReducer(references, parent);
      }

      return Option.liftPredicate(parent, (candidate) => {
        return isInlineReducer(references, candidate);
      });
    }),
  );
};

/**
 * Whether an expression is the accumulator of the reducer, the first parameter, or a property of it.
 */
const isAccumulator = (references: References, reducer: FunctionLike, node: ESTree.Node): boolean => {
  const root = memberRoot(node);

  return Option.exists(Option.all([Option.liftPredicate(root, isNodeOfType('Identifier')), Array.head(reducer.params)]), ([identifier, accumulator]) => {
    return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
      return Array.some(variable.defs, ({ name }) => {
        return name === accumulator;
      });
    });
  });
};

/**
 * Whether a call is a data-first Effect copier, such as `Array.append(accumulator, item)`, applied to the accumulator.
 */
const isEffectCopyOf = (references: References, reducer: FunctionLike, call: ESTree.CallExpression): boolean => {
  return (
    Option.contains(
      Option.flatMap(referencePath(references, call.callee), (path) => {
        return Record.get<string, number>(EFFECT_COPIERS, path);
      }),
      call.arguments.length,
    ) &&
    Option.exists(Array.head(call.arguments), (source) => {
      return isAccumulator(references, reducer, source);
    })
  );
};

/**
 * Rejects copies of reducer accumulators, in a native `reduce` as well as the Effect `Array.reduce`, for a reducer
 * written in place as the last argument of the call. It reports a spread of the accumulator or of a property of it
 * (also of a fixed-size state record, which is written out field by field instead), and the data-first Effect copiers
 * `Array.append`, `Array.appendAll`, `Array.prepend`, `Array.prependAll`, `Record.set` and `Struct.assign` of it. It
 * replaces `oxc/no-accumulating-spread`, which the shared preset turns off: oxc misses the Effect data-first
 * `Array.reduce`, and its help tells authors to mutate the accumulator, which `house/no-mutation` bans (#1079).
 *
 * Known false negatives, since the rule follows the shape of the code the workspace writes:
 * - `Object.assign`, `Array.from` and the array copy methods (`concat`, `slice`, …) of the accumulator;
 * - an Effect copier applied data-last, as in `Array.append(item)(accumulator)` or a step of `pipe(accumulator, …)`;
 * - a reducer passed by name, returned by a factory, imported or wrapped, since only a function written in place
 *   counts;
 * - a destructured accumulator (`({ links }) => …`) and a `const` alias of the accumulator;
 * - a copy inside a callback nested in the reducer (a `match` handler), since the nearest function must be the reducer;
 * - a spread into a call's arguments (`Math.max(...acc)`), which reads the accumulator without copying it into the
 *   result, is allowed on purpose.
 */
export const noReduceAccumulatorCopy = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const copies = Option.exists(enclosingReducer(references, node), (reducer) => {
          return isEffectCopyOf(references, reducer, node);
        });

        if (copies) {
          context.report({
            messageId: 'accumulatorCopy',
            node,
          });
        }
      },
      SpreadElement: (node) => {
        const copies = Option.exists(enclosingReducer(references, node), (reducer) => {
          return !['CallExpression', 'NewExpression'].includes(node.parent.type) && isAccumulator(references, reducer, node.argument);
        });

        if (copies) {
          context.report({
            messageId: 'accumulatorSpread',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow spreading reducer accumulators, or copying them with the data-first Effect Array, Record and Struct copiers.',
    },
    messages: {
      accumulatorCopy:
        'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work, and a fixed-size state is better written out field by field. Carry the state with `Array.mapAccum`, which returns the final state and the mapped items, and join the items afterwards with `Array.flatten`; or build the result without a reducer: `Array.flatMap` or `Array.filterMap` for a list, `Record.fromEntries` for a record. `Array.append` on a `Ref` or `MutableRef` fits only a value built up across effects, and still copies the list each time. `push` is not an alternative, `house/no-mutation` bans it.',
      accumulatorSpread:
        'Do not spread the reducer accumulator, or one of its properties, on every iteration: a growing array or record is copied each time, which can cause quadratic work, and a fixed-size state is better written out field by field. Carry the state with `Array.mapAccum`, which returns the final state and the mapped items, and join the items afterwards with `Array.flatten`.',
    },
    type: 'problem',
  },
});
