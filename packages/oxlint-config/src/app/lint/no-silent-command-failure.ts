import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';
import { isInHandlerOfCommand, isInsideCommand } from '../../shared/lib/ui-commands.ts';

/**
 * The combinators that drop a failure: `Effect.ignore`, called with or without its options, or passed as it is.
 */
const DROPPING_COMBINATORS = ['Effect.ignore'];

/**
 * Whether a node reads a value rather than declares a name: a member, or an identifier that is called or given to a
 * call (`ignore`, `effect.pipe(ignore)`).
 */
const isRead = (node: ESTree.Node): boolean => {
  return node.type === 'MemberExpression' || node.parent?.type === 'CallExpression';
};

/**
 * Bans `Effect.ignore` in a command: in a `Command.Service` class or a `Command.make` call, or in a variable either one
 * reads, under any import or destructured name. A command that ends its RPC call with `Effect.ignore` turns a failed
 * save into a successful run: the optimistic patch is not dropped, nothing is logged and the person is not told. Settle
 * the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps the failure to the component's failure
 * message.
 */
export const noSilentCommandFailure = defineRule({
  create: (context) => {
    const effectImports = packageReferences(context.sourceCode, 'effect');
    const uiImports = packageReferences(context.sourceCode, EFFECT_UI);

    /**
     * Reports an `Effect.ignore` that a command runs.
     */
    const check = (node: ESTree.Node) => {
      if (!isRead(node) || !isReferenceTo(effectImports, node, DROPPING_COMBINATORS)) {
        return;
      }

      if (!isInsideCommand(uiImports, node) && !isInHandlerOfCommand(uiImports, node)) {
        return;
      }

      context.report({
        messageId: 'silentCommandFailure',
        node,
      });
    };

    return {
      Identifier: check,
      MemberExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Effect.ignore` in an Effect UI command, which turns a failed call into a successful run.',
    },
    messages: {
      silentCommandFailure:
        '`Effect.ignore` turns a failed call into a successful run: the optimistic patch is not dropped, nothing is logged and the person is not told. Settle the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps the failure to the failure message.',
    },
    type: 'problem',
  },
});
