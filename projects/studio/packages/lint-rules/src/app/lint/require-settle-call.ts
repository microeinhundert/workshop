import { EFFECT_UI } from '@microeinhundert/oxlint-config/rule-kit/effect-ui-components.ts';
import { isReferenceTo, packageReferences } from '@microeinhundert/oxlint-config/rule-kit/references.ts';
import { isInHandlerOfCommand, isInsideCommand } from '@microeinhundert/oxlint-config/rule-kit/ui-commands.ts';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The combinators a command would settle its call with by hand.
 */
const HAND_WRITTEN_SETTLES = ['Effect.match', 'Effect.matchCause', 'Effect.matchCauseEager', 'Effect.matchCauseEffect', 'Effect.matchCauseEffectEager', 'Effect.matchEager', 'Effect.matchEffect'];

/**
 * Whether a node reads a value rather than declares a name: a member, or an identifier that is called or given to a
 * call (`match(cases)`, `effect.pipe(matchEffect(cases))`).
 */
const isRead = (node: ESTree.Node): boolean => {
  return node.type === 'MemberExpression' || node.parent?.type === 'CallExpression';
};

/**
 * Requires a command to settle its call with `settleCall` (`#src/shared/model/call-failure.ts`): any `Effect.match` variant
 * (`match`, `matchEager`, `matchEffect`, `matchCause`, `matchCauseEager`, `matchCauseEffect`, `matchCauseEffectEager`) in a `Command.Service` class or a `Command.make` call, or in a variable either one reads, is
 * reported, under any import name (a name destructured from `Effect` is not followed, as the `house` rules' `referencePath`
 * does not), since
 * `settleCall` maps the failure to the component's failure message with the text a page shows for it
 * (`callFailureMessage`) and a hand-written match skips that text. `settleCall` lives in the Site, so only the Site
 * enables the rule (`projects/studio/apps/site/tooling/lint/oxlint.ts`).
 */
export const requireSettleCall = defineRule({
  create: (context) => {
    const effectImports = packageReferences(context.sourceCode, 'effect');
    const uiImports = packageReferences(context.sourceCode, EFFECT_UI);

    /**
     * Reports a hand-written settle that a command runs.
     */
    const check = (node: ESTree.Node) => {
      if (!isRead(node) || !isReferenceTo(effectImports, node, HAND_WRITTEN_SETTLES)) {
        return;
      }

      if (!isInsideCommand(uiImports, node) && !isInHandlerOfCommand(uiImports, node)) {
        return;
      }

      context.report({
        messageId: 'handWrittenSettle',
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
      description: 'Require an Effect UI command to settle its call with `settleCall` rather than a hand-written `Effect.match` or any of its variants.',
    },
    messages: {
      handWrittenSettle:
        'Settle the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps a failure to the failure message with the text a page shows for it, instead of a hand-written `Effect.match` or any of its variants. A browser-only command whose failure is not a Studio call failure (`ClipboardRefused` of `copyToClipboard`) cannot use `settleCall`: end it with `Effect.as(success)` and `Effect.catchTag(tag, toFailureMessage)`.',
    },
    type: 'suggestion',
  },
});
