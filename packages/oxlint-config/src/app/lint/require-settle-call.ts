import { Array, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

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
 * Whether a class extends `Command.Service<Self>()(…)`.
 */
const isCommandServiceClass = (references: References, node: ESTree.Node): boolean => {
  if ((node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') || node.superClass?.type !== 'CallExpression') {
    return false;
  }

  const service = node.superClass.callee;

  return service.type === 'CallExpression' && isReferenceTo(references, service.callee, [COMMAND_SERVICE]);
};

/**
 * Whether a node is a call of `Command.make`.
 */
const isCommandMake = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, [COMMAND_MAKE]);
};

/**
 * Whether a node lies inside a command: a `Command.Service` class or a `Command.make` call.
 */
const isInsideCommand = (references: References, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return isCommandServiceClass(references, ancestor) || isCommandMake(references, ancestor);
  });
};

/**
 * Whether a node lies in the initializer of a variable that a command reads, as the handler
 * `const mint = save.pipe(Effect.match(cases))` that `Command.make('notes/MintId', mint)` is given.
 */
const isInHandlerOfCommand = (references: References, node: ESTree.Node): boolean => {
  return pipe(
    ancestorsBelowProgram(node),
    Array.filter((ancestor) => {
      return ancestor.type === 'VariableDeclarator';
    }),
    Array.flatMap((ancestor) => {
      return references.sourceCode.getDeclaredVariables(ancestor);
    }),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.some((reference) => {
      return isInsideCommand(references, reference.identifier);
    }),
  );
};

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
 * reported, under any import or destructured name, since
 * `settleCall` maps the failure to the component's failure message with the text a page shows for it
 * (`callFailureMessage`) and a hand-written match skips that text. `settleCall` lives in the Site, so only the Site
 * enables the rule (`apps/site/tooling/lint/oxlint.ts`).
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
      handWrittenSettle: 'Settle the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps a failure to the failure message with the text a page shows for it, instead of a hand-written `Effect.match` or any of its variants.',
    },
    type: 'suggestion',
  },
});
