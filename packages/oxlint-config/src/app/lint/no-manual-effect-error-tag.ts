import { Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { isInsideBroadEffectHandler, isReasonTagMember, tagMemberFromComparison, tagMemberOf } from '../../shared/lib/tagged-values.ts';

/**
 * Diagnostic for a `_tag` read: tagged reasons have their own catch helpers.
 */
const messageIdFor = (tagMember: ESTree.MemberExpression): 'reason' | 'tag' => {
  if (isReasonTagMember(tagMember)) {
    return 'reason';
  }

  return 'tag';
};

/**
 * Requires Effect's tagged error handlers instead of branching on `_tag` inside a broad catch handler.
 */
export const noManualEffectErrorTag = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      BinaryExpression: (node) => {
        const tagMember = tagMemberFromComparison(node);

        if (Option.isNone(tagMember) || !isInsideBroadEffectHandler(references, node)) {
          return;
        }

        context.report({
          messageId: messageIdFor(tagMember.value),
          node,
        });
      },
      SwitchStatement: (node) => {
        const tagMember = tagMemberOf(node.discriminant);

        if (Option.isNone(tagMember) || !isInsideBroadEffectHandler(references, node)) {
          return;
        }

        context.report({
          messageId: messageIdFor(tagMember.value),
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Use Effect tagged error handlers instead of manually branching on `_tag` in a catch handler.',
    },
    messages: {
      reason: 'Use Effect.catchReason or Effect.catchReasons instead of manually discriminating a tagged `reason` in a broad Effect catch handler.',
      tag: 'Use Effect.catchTag or Effect.catchTags instead of manually discriminating a tagged error in a broad Effect catch handler.',
    },
    type: 'problem',
  },
});
