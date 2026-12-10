import { Array, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isConstAssertion, isTypeAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';

/**
 * A wrapper a chain of assertions runs through without ending: parentheses, a non-null assertion (`!`) and
 * `satisfies`, none of which changes the asserted type.
 */
type ChainLink = ESTree.ParenthesizedExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression;

/**
 * Whether a node is a link a chain of assertions runs through.
 */
const isChainLink: Predicate.Refinement<ESTree.Node, ChainLink> = pipe(isNodeOfType('ParenthesizedExpression'), Predicate.or(isNodeOfType('TSNonNullExpression')), Predicate.or(isNodeOfType('TSSatisfiesExpression')));

/**
 * The outermost link that wraps a node, or the node itself when no link wraps it.
 */
const outermostLink = (node: ESTree.Expression): ESTree.Expression => {
  const { parent } = node;

  if (!isChainLink(parent) || parent.expression !== node) {
    return node;
  }

  return outermostLink(parent);
};

/**
 * The expression inside every link that wraps it.
 */
const innermostLinked = (expression: ESTree.Expression): ESTree.Expression => {
  if (!isChainLink(expression)) {
    return expression;
  }

  return innermostLinked(expression.expression);
};

/**
 * Whether an assertion is not itself the operand of another assertion, so it starts its chain.
 */
const isOutermostAssertionInChain = (assertion: TypeAssertion): boolean => {
  const wrapped = outermostLink(assertion);
  const { parent } = wrapped;

  return !isTypeAssertion(parent) || parent.expression !== wrapped;
};

/**
 * Assertions nested inside each other, through parentheses, `!` and `satisfies`, starting with an expression.
 */
const assertionChain = (expression: ESTree.Expression): readonly TypeAssertion[] => {
  if (!isTypeAssertion(expression)) {
    return [];
  }

  return [expression, ...assertionChain(innermostLinked(expression.expression))];
};

/**
 * Whether an assertion chain holds several assertions, at least one of which is not a `const` assertion.
 */
const isForbiddenAssertionChain = (assertion: TypeAssertion): boolean => {
  const chain = assertionChain(assertion);

  return Predicate.isTupleOfAtLeast(chain, 2) && !Array.every(chain, isConstAssertion);
};

/**
 * Disallows nested TypeScript type assertions, also through `!` and `satisfies`, while permitting chains made only of
 * const assertions.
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
      description: 'Disallow chained TypeScript as and angle-bracket assertions, including chains through parentheses, `!` and `satisfies`.',
    },
    messages: {
      chained: 'This assertion chain discards type evidence. Keep the original precise type, or parse untrusted input at its boundary before narrowing it.',
    },
    type: 'problem',
  },
});
