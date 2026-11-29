import { Function, Match, Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';

/**
 * The prefix of the message a query's `onChange` sends when its result arrives: `ChangedNote`.
 */
const CHANGED = 'Changed';

/**
 * Whether a node is a call of a `loaded` step: `.loaded('note', note)`.
 */
const isLoadedCall = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return callee.type === 'MemberExpression' && isMemberNamed(callee, 'loaded');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a callee is a `send` chained right onto a `loaded(…)` step: `.loaded('note', note).send`.
 */
const isSendAfterLoaded = (callee: ESTree.Node): boolean => {
  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'send')) {
    return false;
  }

  return isLoadedCall(callee.object);
};

/**
 * Whether an argument constructs a `Changed…` message: `NoteMessage.ChangedNote()`.
 */
const isChangedMessage = (argument: ESTree.Node | undefined): boolean => {
  if (argument?.type !== 'CallExpression' || argument.callee.type !== 'MemberExpression') {
    return false;
  }

  return Option.exists(memberName(argument.callee), String.startsWith(CHANGED));
};

/**
 * Reports a Story step that sends a `Changed…` message right after `loaded(…)`, which writes the query's result and
 * sends the message its `onChange` names, if the query has one. The query's `onChange` is declared in the component
 * module, not in the Story file, so the rule cannot see whether it exists and stays conservative: a `Changed…` message
 * sent by hand there is either redundant or sent where no `onChange` exists, and the Story states the first by
 * dropping the `send`, the second by naming the message the query's own handler sends.
 */
export const noChangedAfterLoaded = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isSendAfterLoaded(node.callee) || !isChangedMessage(node.arguments[0])) {
          return;
        }

        context.report({
          messageId: 'changedAfterLoaded',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Disallow sending a query's `Changed…` message right after the Story step `loaded(…)`, which may already send it.",
    },
    messages: {
      changedAfterLoaded: "`loaded(…)` writes the query's result and, when the query has an `onChange`, already sends its message. Drop this `send`, or give the query an `onChange` instead of sending its message by hand.",
    },
    type: 'suggestion',
  },
});
