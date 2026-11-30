import { Array, Function, Match, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether an expression is an empty array literal.
 */
const isEmptyArray = (expression: ESTree.Expression): boolean => {
  const unwrapped = unwrapParentheses(expression);

  return unwrapped.type === 'ArrayExpression' && Array.isReadonlyArrayEmpty(unwrapped.elements);
};

/**
 * Whether an initializer is a list that can be empty or short: a property read (`node.arguments`), or a value with
 * an empty array literal as its fallback (`list ?? []`).
 */
const isListSource = (init: ESTree.Expression): boolean => {
  return Match.value(unwrapParentheses(init)).pipe(
    Match.discriminator('type')('MemberExpression', Function.constTrue),
    Match.discriminator('type')('LogicalExpression', ({ right }) => {
      return isEmptyArray(right);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a pattern gives an element a default, which only a position that may be missing needs.
 */
const hasDefault = (pattern: ESTree.ArrayPattern): boolean => {
  return Array.some(pattern.elements, (element) => {
    return element?.type === 'AssignmentPattern';
  });
};

/**
 * Rejects destructuring an array that is not a tuple, since `noUncheckedIndexedAccess` types each element as present
 * while the list may be shorter: a declaration whose initializer is a property read (`const [first] = node.arguments`)
 * or has an empty array literal as its fallback (`const [first] = list ?? []`), and an array pattern with a default
 * for an element (`const [red = 0] = pixels`). Read the element with `Array.head` or `Array.get` and handle the `Option`.
 *
 * The rule sees only the syntax tree, not types, so it reports no call, identifier or parameter pattern, whose tuple
 * or list type it cannot tell (`const [width, height] = yield* size`, `([name, value]) => …`), and a property read
 * that holds a tuple is reported too; bind it to a local name, narrow that name (`Predicate.isTupleOf`) and destructure it.
 */
export const noArrayDestructuring = defineRule({
  create: (context) => {
    return {
      ArrayPattern: (node) => {
        if (hasDefault(node)) {
          context.report({
            messageId: 'destructure',
            node,
          });
        }
      },
      VariableDeclarator: (node) => {
        if (node.id.type === 'ArrayPattern' && !hasDefault(node.id) && Predicate.isNotNull(node.init) && isListSource(node.init)) {
          context.report({
            messageId: 'destructure',
            node: node.id,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow destructuring an array that is not a tuple; read it with Array.head or Array.get.',
    },
    messages: {
      destructure:
        'Do not destructure a list that may be shorter than the pattern. Read the element with `Array.head` or `Array.get` from `effect` and handle the `Option`. A list narrowed to a tuple (`Predicate.isTupleOf(list, 1)`) destructures from a local name: bind it first (`const callArguments = node.arguments`), narrow that name, then `const [first] = callArguments`.',
    },
    type: 'suggestion',
  },
});
