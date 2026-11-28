import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../shared/node-ancestors.ts';
import { isQualifiedMember } from '../shared/qualified-member.ts';

/**
 * Whether a node is the object property `cause`.
 */
const isCauseProperty = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', ({ key }) => {
      return Match.value(key).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return name === 'cause';
        }),
        Match.discriminator('type')('Literal', ({ value }) => {
          return value === 'cause';
        }),
        Match.orElse(Function.constFalse),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans a `cause` field declared with `Schema.Defect`, which encodes the name and message of a wrapped foreign error
 * and so sends them to whoever receives the failure. A failure spreads `FAILURE_FIELDS`, whose cause never encodes.
 */
export const noEncodedFailureCause = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isQualifiedMember(node.callee, ['Schema.Defect'])) {
          return;
        }

        const cause = Array.findFirst(ancestorsBelowProgram(node), isCauseProperty);

        if (Option.isNone(cause)) {
          return;
        }

        context.report({
          messageId: 'encodedCause',
          node: cause.value,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a cause field declared with Schema.Defect, which encodes the wrapped error for the receiver.',
    },
    messages: {
      encodedCause: '`Schema.Defect` encodes the name and message of the wrapped error into the wire form of this failure. Spread `FAILURE_FIELDS`, whose `cause` stays on the server.',
    },
    type: 'problem',
  },
});
