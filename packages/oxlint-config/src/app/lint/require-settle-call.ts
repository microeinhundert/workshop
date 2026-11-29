import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The combinators a command would settle its call with by hand.
 */
const HAND_WRITTEN_SETTLES = ['Effect.match', 'Effect.matchCause', 'Effect.matchCauseEager', 'Effect.matchCauseEffect', 'Effect.matchCauseEffectEager', 'Effect.matchEager', 'Effect.matchEffect'];

/**
 * The constructor of a Command class below the package: `class SaveNote extends Command.Service<SaveNote>()(…)`.
 */
const COMMAND_SERVICE = 'Command.Service';

/**
 * The constructor of a Command whose body needs nothing else: `Command.make('notes/MintId', body)`.
 */
const COMMAND_MAKE = 'Command.make';

/**
 * Whether a node reads one of the given paths below the package, under any local name of its import.
 */
const readsOneOf = (references: References, paths: readonly string[], node: ESTree.Node): boolean => {
  return Option.exists(referencePath(references, node), (read) => {
    return Array.contains(paths, read);
  });
};

/**
 * Whether a node reads one path below the package, under any local name of its import.
 */
const readsPath = (references: References, path: string, node: ESTree.Node): boolean => {
  return readsOneOf(references, [path], node);
};

/**
 * Whether a class extends `Command.Service<Self>()(…)`.
 */
const isCommandServiceClass = (references: References, node: ESTree.Node): boolean => {
  if ((node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') || node.superClass?.type !== 'CallExpression') {
    return false;
  }

  const service = node.superClass.callee;

  return service.type === 'CallExpression' && readsPath(references, COMMAND_SERVICE, service.callee);
};

/**
 * Whether a node is a call of `Command.make`.
 */
const isCommandMake = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && readsPath(references, COMMAND_MAKE, node.callee);
};

/**
 * Requires a command to settle its call with `settleCall` (`#src/shared/model/call-failure.ts`): any `Effect.match` variant
 * (`match`, `matchEager`, `matchEffect`, `matchCause`, `matchCauseEager`, `matchCauseEffect`, `matchCauseEffectEager`) in a `Command.Service` class or a `Command.make` call is reported, since
 * `settleCall` maps the failure to the component's failure message with the text a page shows for it
 * (`callFailureMessage`) and a hand-written match skips that text. `settleCall` lives in the Site, so only the Site
 * enables the rule (`apps/site/tooling/lint/oxlint.ts`).
 */
export const requireSettleCall = defineRule({
  create: (context) => {
    const effectImports = packageReferences(context.sourceCode, 'effect');
    const uiImports = packageReferences(context.sourceCode, EFFECT_UI);

    return {
      MemberExpression: (node) => {
        const isInCommand = Array.some(ancestorsBelowProgram(node), (ancestor) => {
          return isCommandServiceClass(uiImports, ancestor) || isCommandMake(uiImports, ancestor);
        });

        if (!isInCommand || !readsOneOf(effectImports, HAND_WRITTEN_SETTLES, node)) {
          return;
        }

        context.report({
          messageId: 'handWrittenSettle',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require an Effect UI command to settle its call with `settleCall` rather than a hand-written `Effect.match` or any of its variants.',
    },
    messages: {
      handWrittenSettle: 'Settle the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps a failure to the failure message with the text a page shows for it, instead of a hand-written `Effect.match` or any of its variants.',
    },
    type: 'suggestion',
  },
});
