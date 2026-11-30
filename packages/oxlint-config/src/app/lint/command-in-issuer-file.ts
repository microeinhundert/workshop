import { Array } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { componentConstructions, EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * The constructors of a Command below the package.
 */
const COMMAND_CONSTRUCTORS: readonly string[] = ['Command.Service', 'Command.make'];

/**
 * Reports a node that reads a Command constructor.
 */
const reportCommand = (context: Context, references: References, node: ESTree.Node): void => {
  if (!isReferenceTo(references, node, COMMAND_CONSTRUCTORS)) {
    return;
  }

  context.report({
    messageId: 'commandOutsideIssuer',
    node,
  });
};

/**
 * Keeps each Command in the module of the component that issues it: a `Command.Service` or `Command.make` in a module
 * that defines no `Html.component` is reported, whether read from the `Command` module or imported by name from
 * `@effect/ui/Command` (`import { make } from '@effect/ui/Command'`), also in a `client/` directory. What several issuers
 * share there are the pieces a Command is built from (its options, its save function), never a Command, which only the
 * issuing component's module defines.
 */
export const commandInIssuerFile = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);

    if (Array.isReadonlyArrayNonEmpty(componentConstructions(context.sourceCode))) {
      return {};
    }

    return {
      CallExpression: (node) => {
        if (node.callee.type === 'Identifier') {
          reportCommand(context, references, node.callee);
        }
      },
      MemberExpression: (node) => {
        reportCommand(context, references, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require each Effect UI Command to be defined in the module of the component that issues it.',
    },
    messages: {
      commandOutsideIssuer: "This module defines no component. Define the Command in the module of the component that issues it, or share its pieces (options, a save function) from the feature's `client/` directory.",
    },
    type: 'suggestion',
  },
});
