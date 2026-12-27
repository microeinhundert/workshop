import { Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isInsideBroadEffectHandler } from '../../shared/lib/effect/broad-catch-handlers.ts';
import { isReasonTaggedCall, isReasonTagMember, tagMemberFromComparison, tagMemberOf } from '../../shared/lib/effect/tag-reads.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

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
 * A reporter of a `_tag` read inside a broad catch handler, as a tag or a reason by what it reads.
 */
const tagReader = (context: Context, references: References) => {
  return (node: ESTree.Node, tagMember: Option.Option<ESTree.MemberExpression>): void => {
    if (Option.isSome(tagMember) && isInsideBroadEffectHandler(references, node)) {
      context.report({
        messageId: messageIdFor(tagMember.value),
        node,
      });
    }
  };
};

/**
 * Requires Effect's tagged error handlers instead of branching on `_tag` inside a broad catch handler, or on a reason
 * with `Predicate.isTagged(error.reason, …)`. The handler is a function written in the call, or a local function the
 * call takes by name (`Effect.catchIf(isTimeout, …)`).
 */
export const noManualEffectErrorTag = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');
    const reportTagRead = tagReader(context, references);

    return {
      BinaryExpression: (node) => {
        reportTagRead(node, tagMemberFromComparison(node));
      },
      CallExpression: (node) => {
        if (isReasonTaggedCall(references, node) && isInsideBroadEffectHandler(references, node)) {
          context.report({
            messageId: 'reason',
            node,
          });
        }
      },
      SwitchStatement: (node) => {
        reportTagRead(node, tagMemberOf(node.discriminant));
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
