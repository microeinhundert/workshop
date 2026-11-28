import { Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../shared/member-name.ts';

/**
 * The prefix of the message a query's `onChange` sends when its result arrives: `ChangedNote`.
 */
const CHANGED = 'Changed';

/**
 * Whether a callee is a `send` chained right onto a `loaded(…)` step: `.loaded('note', note).send`.
 */
const isSendAfterLoaded = (callee: ESTree.Node): boolean => {
  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'send')) {
    return false;
  }

  const { object } = callee;

  return object.type === 'CallExpression' && object.callee.type === 'MemberExpression' && isMemberNamed(object.callee, 'loaded');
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
 * already sends the message its `onChange` names.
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
      description: "Disallow sending a query's `Changed…` message right after the Story step `loaded(…)`, which already sends it.",
    },
    messages: {
      changedAfterLoaded: "`loaded(…)` writes the query's result and already sends its `onChange` message. Drop this `send`.",
    },
    type: 'suggestion',
  },
});
