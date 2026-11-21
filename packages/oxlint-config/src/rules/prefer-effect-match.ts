import { HashSet, Option } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { EQUALITY_OPERATORS } from '../shared/tagged-values.ts';

/**
 * Whether a node is a literal, including a template literal without substitutions.
 */
const isLiteral = (node: ESTree.Node): boolean => {
  return node.type === 'Literal' || (node.type === 'TemplateLiteral' && node.expressions.length === 0);
};

/**
 * Source text of the value an equality test compares against a literal.
 */
const comparedValue = (sourceCode: SourceCode, test: ESTree.Expression): Option.Option<string> => {
  if (test.type !== 'BinaryExpression' || !HashSet.has(EQUALITY_OPERATORS, test.operator)) {
    return Option.none();
  }

  if (isLiteral(test.left)) {
    return Option.some(sourceCode.getText(test.right));
  }

  if (isLiteral(test.right)) {
    return Option.some(sourceCode.getText(test.left));
  }

  return Option.none();
};

/**
 * Number of literal checks a ternary chain makes on `value`, or none when a nested ternary tests anything else.
 */
const literalCheckCount = (sourceCode: SourceCode, conditional: ESTree.ConditionalExpression, value: string): Option.Option<number> => {
  const { alternate } = conditional;

  if (alternate.type !== 'ConditionalExpression') {
    return Option.some(1);
  }

  if (!Option.contains(comparedValue(sourceCode, alternate.test), value)) {
    return Option.none();
  }

  return Option.map(literalCheckCount(sourceCode, alternate, value), (count) => {
    return count + 1;
  });
};

/**
 * Requires `Match` for ternary chains that compare one value against several literals.
 */
export const preferEffectMatch = defineRule({
  create: (context) => {
    return {
      ConditionalExpression: (node) => {
        if (node.parent.type === 'ConditionalExpression') {
          return;
        }

        const checks = Option.flatMap(comparedValue(context.sourceCode, node.test), (value) => {
          return literalCheckCount(context.sourceCode, node, value);
        });

        if (
          !Option.exists(checks, (count) => {
            return count > 1;
          })
        ) {
          return;
        }

        context.report({
          messageId: 'preferMatch',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Use Match from Effect for chained literal ternaries over the same value.',
    },
    messages: {
      preferMatch: 'Use Match from Effect instead of a chained literal ternary.',
    },
    type: 'problem',
  },
});
