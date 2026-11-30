import { Array, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { componentConstructions, EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * The constructors of a Command below the package.
 */
const COMMAND_CONSTRUCTORS: readonly string[] = ['Command.Service', 'Command.make'];

/**
 * The directory of the client modules a feature's components share, such as its queries.
 */
const CLIENT_DIRECTORY = '/client/';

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
 * `@effect/ui/Command` (`import { make } from '@effect/ui/Command'`), unless the module lies in a `client/` directory, where the pieces
 * several issuers build their own Commands from live.
 */
export const commandInIssuerFile = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);
    const isIssuer = Array.isReadonlyArrayNonEmpty(componentConstructions(context.sourceCode)) || pipe(context.filename, String.replaceAll('\\', '/'), String.includes(CLIENT_DIRECTORY));

    if (isIssuer) {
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
      commandOutsideIssuer: "This module defines no component. Define the Command in the module of the component that issues it, or share its pieces from the feature's `client/` directory.",
    },
    type: 'suggestion',
  },
});
