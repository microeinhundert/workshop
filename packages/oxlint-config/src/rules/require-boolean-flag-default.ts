import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isQualifiedMember } from '../shared/qualified-member.ts';

/**
 * Whether a pipeline argument explicitly declares a flag's absent value.
 */
const declaresDefault = (node: ESTree.Node) => {
  return node.type === 'CallExpression' && isQualifiedMember(node.callee, ['Flag.withDefault']);
};

/**
 * Whether a boolean flag's pipeline declares its absent value.
 */
const hasDefault = (node: ESTree.CallExpression) => {
  const member = node.parent;

  if (member.type !== 'MemberExpression' || member.object !== node || member.property.type !== 'Identifier' || member.property.name !== 'pipe') {
    return false;
  }

  const pipeline = member.parent;

  return pipeline.type === 'CallExpression' && Array.some(pipeline.arguments, declaresDefault);
};

/**
 * Requires boolean CLI flags to state their absent value, so omitting a switch runs its intended default mode.
 */
export const requireBooleanFlagDefault = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isQualifiedMember(node.callee, ['Flag.Boolean']) || hasDefault(node)) {
          return;
        }

        context.report({
          messageId: 'booleanDefault',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require an explicit default for boolean CLI flags.',
    },
    messages: {
      booleanDefault: 'Declare the absent value of a boolean switch with Flag.withDefault(false) or Flag.withDefault(true).',
    },
    type: 'problem',
  },
});
