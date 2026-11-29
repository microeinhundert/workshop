import { Array, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../../shared/lib/parentheses.ts';
import { isConstAssertion, isTypeAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * Outermost parenthesized expression that wraps a node, or the node itself when it is not parenthesized.
 */
const outermostParenthesized = (node: ESTree.Expression): ESTree.Expression => {
  const { parent } = node;

  if (parent.type !== 'ParenthesizedExpression' || parent.expression !== node) {
    return node;
  }

  return outermostParenthesized(parent);
};

/**
 * Whether an assertion is not itself the operand of another assertion, so it starts its chain.
 */
const isOutermostAssertionInChain = (assertion: TypeAssertion): boolean => {
  const wrapped = outermostParenthesized(assertion);
  const { parent } = wrapped;

  return !isTypeAssertion(parent) || parent.expression !== wrapped;
};

/**
 * Assertions nested directly inside each other, through parentheses, starting with an expression.
 */
const assertionChain = (expression: ESTree.Expression): readonly TypeAssertion[] => {
  if (!isTypeAssertion(expression)) {
    return [];
  }

  return [expression, ...assertionChain(unwrapParentheses(expression.expression))];
};

/**
 * Whether an assertion chain holds several assertions, at least one of which is not a `const` assertion.
 */
const isForbiddenAssertionChain = (assertion: TypeAssertion): boolean => {
  const chain = assertionChain(assertion);

  return Predicate.isTupleOfAtLeast(chain, 2) && !Array.every(chain, isConstAssertion);
};

/**
 * Disallows nested TypeScript type assertions, while permitting chains made only of const assertions.
 */
export const noChainedTypeAssertions = defineRule({
  create: (context) => {
    /**
     * Reports the outermost assertion of a forbidden chain.
     */
    const checkTypeAssertion = (node: TypeAssertion) => {
      if (!isOutermostAssertionInChain(node) || !isForbiddenAssertionChain(node)) {
        return;
      }

      context.report({
        messageId: 'chained',
        node,
      });
    };

    return {
      TSAsExpression: checkTypeAssertion,
      TSTypeAssertion: checkTypeAssertion,
    };
  },
  meta: {
    docs: {
      description: 'Disallow chained TypeScript as and angle-bracket assertions, including parenthesized chains.',
    },
    messages: {
      chained: 'This assertion chain discards type evidence. Keep the original precise type, or parse untrusted input at its boundary before narrowing it.',
    },
    type: 'problem',
  },
});
