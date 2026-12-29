import { Array, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { soleParameter } from '../../shared/lib/sole-parameters.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that maps each element to an array and joins the arrays.
 */
const FLAT_MAP = ['Array.flatMap'];

/**
 * The function that maps each element.
 */
const MAP = ['Array.map'];

/**
 * An `Array.map` of a function literal: the array it maps.
 */
interface InnerMap {
  readonly array: ESTree.Node;
}

/**
 * The arrow function a call takes as its last argument.
 */
const callback = (call: ESTree.CallExpression): Option.Option<ESTree.ArrowFunctionExpression> => {
  return Option.filter(Array.last(call.arguments), isNodeOfType('ArrowFunctionExpression'));
};

/**
 * Whether a call maps with a function literal of one parameter.
 */
const mapsWithLiteral = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, MAP) && Option.isSome(Option.flatMap(callback(call), soleParameter));
};

/**
 * The array an expression maps: that of `Array.map(array, f)`, or the subject of a `pipe` whose one step maps.
 */
const innerMap = (references: References, expression: ESTree.Node): Option.Option<InnerMap> => {
  return Option.gen(function* () {
    const call = yield* Option.liftPredicate(unwrapSyntax(expression), isNodeOfType('CallExpression'));

    if (mapsWithLiteral(references, call)) {
      const array = yield* Option.filter(Array.head(call.arguments), () => {
        return Predicate.isTupleOf(call.arguments, 2);
      });

      return {
        array,
      };
    }

    const { steps, value } = yield* pipeCall(references, call);
    const step = yield* Option.filter(Array.head(steps), isNodeOfType('CallExpression'));

    if (!Predicate.isTupleOf(steps, 1) || !mapsWithLiteral(references, step)) {
      return yield* Option.none<InnerMap>();
    }

    return {
      array: value,
    };
  });
};

/**
 * Whether a `flatMap` pairs every element with every element of another array: its
 * callback only returns an `Array.map` of an array that does not read the element.
 */
const isCartesian = (context: Context, references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(callback(call), (outer) => {
    const inner = Option.flatMap(returnedExpression(outer), (returned) => {
      return innerMap(references, returned);
    });

    return Option.exists(Option.all([soleParameter(outer), inner]), ([element, { array }]) => {
      return !holdsNode(array, context.sourceCode.visitorKeys, (node) => {
        return isIdentifierNamed(node, element);
      });
    });
  });
};

/**
 * Requires `Array.cartesianWith(first, second, combine)` for every pair of two arrays, not an `Array.map` nested in an
 * `Array.flatMap`, which says it by its shape alone. An inner array that is read from the outer element is no pairing.
 */
export const preferArrayCartesian = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (isReferenceTo(references, node.callee, FLAT_MAP) && isCartesian(context, references, node)) {
          context.report({
            messageId: 'arrayCartesian',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Array.cartesianWith` for every pair of two arrays, not an `Array.map` nested in an `Array.flatMap`.',
    },
    messages: {
      arrayCartesian:
        'This pairs every element of one array with every element of another, which `Array.cartesianWith(first, second, combine)` does by name (`Array.cartesian(first, second)` for the pairs themselves), not an `Array.map` nested in an `Array.flatMap`.',
    },
    type: 'suggestion',
  },
});
