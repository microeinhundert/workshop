import { defineRule } from 'vite-plus/lint/plugins';

import { isQualifiedMember } from './qualified-member.ts';

/**
 * What a rule that bans members of imported modules reports: the qualified members (`Effect.runPromise`), the
 * diagnostic and its id, and the rule's description.
 */
interface BannedMembers {
  readonly description: string;
  readonly members: readonly string[];
  readonly message: string;
  readonly messageId: string;
}

/**
 * A rule that reports every read of the given qualified members, called or passed as a value.
 */
export const bannedMembersRule = ({ description, members, message, messageId }: BannedMembers) => {
  return defineRule({
    create: (context) => {
      return {
        MemberExpression: (node) => {
          if (!isQualifiedMember(node, members)) {
            return;
          }

          context.report({
            messageId,
            node,
          });
        },
      };
    },
    meta: {
      docs: {
        description,
      },
      messages: {
        [messageId]: message,
      },
      type: 'problem',
    },
  });
};
