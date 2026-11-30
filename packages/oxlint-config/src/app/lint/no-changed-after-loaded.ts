import { Array, Function, Match, Option, String } from 'effect';
import { defineRule, type Definition, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { importedName } from '../../shared/lib/module-imports.ts';
import type { IdentifierNode } from '../../shared/lib/node-types.ts';
import { isImportBinding, resolveVariable } from '../../shared/lib/scope.ts';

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
 * Whether a definition is an import specifier that imports a name of the `Changed…` messages, under any local name:
 * `import { ChangedNote as noteChanged } from './note-message.ts'`.
 */
const importsChangedName = ({ node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ImportSpecifier', (specifier) => {
      return Option.exists(importedName(specifier), String.startsWith(CHANGED));
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an identifier reads a binding imported under a `Changed…` name from another module, whatever its local name:
 * `import { ChangedNote } from './note-message.ts'`.
 */
const isImportedChangedName = (sourceCode: SourceCode, identifier: IdentifierNode): boolean => {
  return (
    isImportBinding(sourceCode, identifier) &&
    Option.exists(resolveVariable(sourceCode, identifier), ({ defs }) => {
      return Array.some(defs, importsChangedName);
    })
  );
};

/**
 * Whether a callee names a `Changed…` message constructor: a member of a message namespace (`NoteMessage.ChangedNote`),
 * or a constructor imported on its own, under any local name (`ChangedNote`).
 */
const isChangedConstructor = (sourceCode: SourceCode, callee: ESTree.Node): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.exists(memberName(member), String.startsWith(CHANGED));
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return isImportedChangedName(sourceCode, identifier);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an argument constructs a `Changed…` message: `NoteMessage.ChangedNote()`, or `ChangedNote()` imported.
 */
const isChangedMessage = (sourceCode: SourceCode, argument: ESTree.Node | undefined): boolean => {
  return argument?.type === 'CallExpression' && isChangedConstructor(sourceCode, argument.callee);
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
        if (!isSendAfterLoaded(node.callee) || !isChangedMessage(context.sourceCode, node.arguments[0])) {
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
