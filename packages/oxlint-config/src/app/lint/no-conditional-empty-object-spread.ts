import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../../shared/lib/parentheses.ts';

/**
 * Whether an expression is an object literal without properties.
 */
const isEmptyObjectExpression = (node: ESTree.Expression): boolean => {
  return node.type === 'ObjectExpression' && Array.isReadonlyArrayEmpty(node.properties);
};

/**
 * Whether the branch a conditional expression takes when its test holds is an empty object literal.
 */
const hasEmptyConsequent: Predicate.Predicate<ESTree.ConditionalExpression> = ({ consequent }) => {
  return isEmptyObjectExpression(consequent);
};

/**
 * Whether the branch a conditional expression takes otherwise is an empty object literal.
 */
const hasEmptyAlternate: Predicate.Predicate<ESTree.ConditionalExpression> = ({ alternate }) => {
  return isEmptyObjectExpression(alternate);
};

/**
 * Whether either branch of a conditional expression is an empty object literal.
 */
const hasEmptyObjectBranch: Predicate.Predicate<ESTree.ConditionalExpression> = pipe(hasEmptyConsequent, Predicate.or(hasEmptyAlternate));

/**
 * Whether a spread argument is a conditional expression with an empty object literal in either branch.
 */
const isConditionalEmptyObjectSpread = (node: ESTree.Expression): boolean => {
  const conditional = unwrapParentheses(node);

  return conditional.type === 'ConditionalExpression' && hasEmptyObjectBranch(conditional);
};

/**
 * Whether a spread argument is `condition && { … }`, which spreads nothing when the condition is falsy.
 */
const isLogicalObjectSpread = (node: ESTree.Expression): boolean => {
  const logical = unwrapParentheses(node);

  return Match.value(logical).pipe(
    Match.discriminator('type')('LogicalExpression', ({ operator, right }) => {
      return operator === '&&' && unwrapParentheses(right).type === 'ObjectExpression';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The diagnostic for a spread that omits properties through a condition, or none for an ordinary spread.
 */
const conditionalSpreadMessage = (node: ESTree.Expression): Option.Option<'avoid' | 'logical'> => {
  if (isConditionalEmptyObjectSpread(node)) {
    return Option.some('avoid');
  }

  if (isLogicalObjectSpread(node)) {
    return Option.some('logical');
  }

  return Option.none();
};

/**
 * Bans conditional empty-object spreads and `&&` object spreads without changing their omission semantics.
 */
export const noConditionalEmptyObjectSpread = defineRule({
  create: (context) => {
    return {
      SpreadElement: (node) => {
        const messageId = conditionalSpreadMessage(node.argument);

        if (node.parent.type !== 'ObjectExpression' || Option.isNone(messageId)) {
          return;
        }

        context.report({
          messageId: messageId.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow object spreads that omit fields by conditionally spreading an empty object or a falsy `&&` operand.',
    },
    messages: {
      avoid: 'This conditional spread hides property omission behind an empty object. Build the object in separate statements and add the property only when present.',
      logical: 'This `&&` spread hides property omission behind a falsy value. Build the object in separate statements and add the property only when present.',
    },
    type: 'suggestion',
  },
});
