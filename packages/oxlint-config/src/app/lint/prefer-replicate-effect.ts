import { Array, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that runs an effect for each element of a collection.
 */
const FOR_EACH = ['Effect.forEach'];

/**
 * The function that builds an array from an iterable or an array-like object.
 */
const ARRAY_FROM = ['Array.from'];

/**
 * The function that builds an array of consecutive numbers.
 */
const ARRAY_RANGE = ['Array.range'];

/**
 * The function that builds an array of a given length from a callback.
 */
const ARRAY_MAKE_BY = ['Array.makeBy'];

/**
 * Whether an object member is the key `length`, written statically.
 */
const isLengthMember = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  if (property.type !== 'Property' || property.computed) {
    return false;
  }

  return property.key.type === 'Identifier' && property.key.name === 'length';
};

/**
 * Whether a call is `Array.from({ length: … })`: one argument, an object with a `length` key.
 */
const isCountingCall = (references: References, call: ESTree.CallExpression): boolean => {
  const { arguments: args } = call;

  if (!isReferenceTo(references, call.callee, ARRAY_FROM) || !Predicate.isTupleOf(args, 1)) {
    return false;
  }

  const [argument] = args;

  return argument.type === 'ObjectExpression' && Array.some(argument.properties, isLengthMember);
};

/**
 * Whether a function reads none of its parameters: it takes none, or each is never read in its body.
 */
const ignoresElement = (context: Context, callback: ESTree.ArrowFunctionExpression | ESTree.Function): boolean => {
  return Array.every(context.sourceCode.getDeclaredVariables(callback), (variable) => {
    return Array.isReadonlyArrayEmpty(variable.references);
  });
};

/**
 * Whether an argument is an inline function that ignores its element.
 */
const isIgnoringCallback = (context: Context, node: ESTree.Node | undefined): boolean => {
  return Option.fromUndefinedOr(node).pipe(
    Option.map(unwrapSyntax),
    Option.exists((callback) => {
      if (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') {
        return false;
      }

      return ignoresElement(context, callback);
    }),
  );
};

/**
 * Whether an argument is the literal `1`.
 */
const isLiteralOne = (node: ESTree.Node | undefined): boolean => {
  return Option.fromUndefinedOr(node).pipe(
    Option.map(unwrapSyntax),
    Option.exists((argument) => {
      return argument.type === 'Literal' && argument.value === 1;
    }),
  );
};

/**
 * Whether a call is `Array.range(1, …)` (a range from 1 has as many elements as its end, where `range(0, n)` has one
 * more and `range(2, n)` fewer), or `Array.makeBy(count, callback)` of a callback that reads no argument: an array of
 * numbers or of one repeated value, made only to be counted.
 */
const isCountingBuilder = (context: Context, references: References, call: ESTree.CallExpression): boolean => {
  if (isReferenceTo(references, call.callee, ARRAY_RANGE)) {
    return isLiteralOne(call.arguments[0]);
  }

  return isReferenceTo(references, call.callee, ARRAY_MAKE_BY) && isIgnoringCallback(context, call.arguments[1]);
};

/**
 * Whether an expression is `Array.from({ length: … })`, `Array.range(…)` or `Array.makeBy(count, () => …)`, an array
 * made only to be counted.
 */
const isCountingArray = (context: Context, references: References, node: ESTree.Node | undefined): boolean => {
  return Option.fromUndefinedOr(node).pipe(
    Option.map(unwrapSyntax),
    Option.exists((array) => {
      if (array.type !== 'CallExpression') {
        return false;
      }

      return isCountingCall(references, array) || isCountingBuilder(context, references, array);
    }),
  );
};

/**
 * Whether a call is `Effect.forEach(callback, …)` of a callback that ignores its element, the data-last form that a
 * pipe applies to its value.
 */
const isForEachStep = (context: Context, references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, FOR_EACH)) {
    return false;
  }

  return isIgnoringCallback(context, step.arguments[0]);
};

/**
 * Whether a call is `pipe(Array.from({ length: … }), Effect.forEach(() => …), …)`: the counting array first, then
 * straight after it a `forEach` step of a callback that ignores its element (a step between them, such as
 * `Array.take`, can change the count).
 */
const isPipedReplication = (context: Context, references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isCountingArray(context, references, value)) {
      return false;
    }

    return Option.exists(Array.head(steps), (step) => {
      return isForEachStep(context, references, step);
    });
  });
};

/**
 * Whether a call is `Effect.forEach(Array.from({ length: … }), () => …)`.
 */
const isDataFirstReplication = (context: Context, references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, FOR_EACH) || !isCountingArray(context, references, call.arguments[0])) {
    return false;
  }

  return isIgnoringCallback(context, call.arguments[1]);
};

/**
 * Requires `Effect.replicateEffect(effect, count)` to run one effect `count` times, instead of `Effect.forEach` over
 * `Array.from({ length: count })` with a callback that ignores its element, which builds an array to count it.
 */
export const preferReplicateEffect = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (isDataFirstReplication(context, references, node) || isPipedReplication(context, references, node)) {
          context.report({
            messageId: 'replicateEffect',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Effect.replicateEffect` to run an effect a number of times, not `Effect.forEach` over `Array.from({ length })`, `Array.range` or `Array.makeBy` with a callback that ignores its element.',
    },
    messages: {
      replicateEffect:
        'Run one effect a number of times with `Effect.replicateEffect(effect, count)` (sequential by default; `{ concurrency }` and `{ discard: true }` as options), not `Effect.forEach` over `Array.from({ length: count })`, `Array.range(1, count)` or `Array.makeBy(count, () => …)` with a callback that ignores its element. `Array.range` and `Array.makeBy` run at least once, where `replicateEffect` runs zero times for a count below 1: guard a count that may be below 1. `replicateEffect` builds the effect once and runs that value each time: wrap a callback that computes a value before it returns its effect in `Effect.suspend(() => …)` first, or every run repeats the first value.',
    },
    type: 'suggestion',
  },
});
