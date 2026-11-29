import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../shared/effect-ui-components.ts';
import { importedPath, packageImports, type PackageImports } from '../shared/module-imports.ts';
import { ancestorsBelowProgram } from '../shared/node-ancestors.ts';

/**
 * The combinator a command would settle its call with by hand.
 */
const HAND_WRITTEN_SETTLE = 'Effect.match';

/**
 * The constructor of a Command class below the package: `class SaveNote extends Command.Service<SaveNote>()(…)`.
 */
const COMMAND_SERVICE = 'Command.Service';

/**
 * The constructor of a Command whose body needs nothing else: `Command.make('notes/MintId', body)`.
 */
const COMMAND_MAKE = 'Command.make';

/**
 * Whether a node reads one path below the package, under any local name of its import.
 */
const readsPath = (imports: PackageImports, path: string, node: ESTree.Node): boolean => {
  return Option.exists(importedPath(imports, node), (read) => {
    return read === path;
  });
};

/**
 * Whether a class extends `Command.Service<Self>()(…)`.
 */
const isCommandServiceClass = (imports: PackageImports, node: ESTree.Node): boolean => {
  if ((node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') || node.superClass?.type !== 'CallExpression') {
    return false;
  }

  const service = node.superClass.callee;

  return service.type === 'CallExpression' && readsPath(imports, COMMAND_SERVICE, service.callee);
};

/**
 * Whether a node is a call of `Command.make`.
 */
const isCommandMake = (imports: PackageImports, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && readsPath(imports, COMMAND_MAKE, node.callee);
};

/**
 * Requires a command to settle its call with `settleCall` (`#src/shared/model/call-failure.ts`): an `Effect.match` in
 * a `Command.Service` class or a `Command.make` call is reported, since `settleCall` maps the failure to the
 * component's failure message with the text a page shows for it (`callFailureMessage`) and a hand-written match skips
 * that text.
 */
export const requireSettleCall = defineRule({
  create: (context) => {
    const { ast } = context.sourceCode;
    const effectImports = packageImports(ast, 'effect');
    const uiImports = packageImports(ast, EFFECT_UI);

    return {
      MemberExpression: (node) => {
        const isInCommand = Array.some(ancestorsBelowProgram(node), (ancestor) => {
          return isCommandServiceClass(uiImports, ancestor) || isCommandMake(uiImports, ancestor);
        });

        if (!isInCommand || !readsPath(effectImports, HAND_WRITTEN_SETTLE, node)) {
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
      description: 'Require an Effect UI command to settle its call with `settleCall` rather than a hand-written `Effect.match`.',
    },
    messages: {
      handWrittenSettle: 'Settle the call with `settleCall` (`#src/shared/model/call-failure.ts`), which maps a failure to the failure message with the text a page shows for it, instead of a hand-written `Effect.match`.',
    },
    type: 'suggestion',
  },
});
