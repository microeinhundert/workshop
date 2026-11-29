import { Array, Option, pipe, String } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { componentDefinitions, EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { packageReferences, referencePath } from '../../shared/lib/references.ts';

/**
 * The constructors of a Command below the package.
 */
const COMMAND_CONSTRUCTORS: readonly string[] = ['Command.Service', 'Command.make'];

/**
 * The directory of the client modules a feature's components share, such as its queries.
 */
const CLIENT_DIRECTORY = '/client/';

/**
 * Keeps each Command in the module of the component that issues it: a `Command.Service` or `Command.make` in a module
 * that defines no `Html.component` is reported, unless the module lies in a `client/` directory, where the pieces
 * several issuers build their own Commands from live.
 */
export const commandInIssuerFile = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT_UI);
    const isIssuer = Array.isReadonlyArrayNonEmpty(componentDefinitions(context.sourceCode)) || pipe(context.filename, String.replaceAll('\\', '/'), String.includes(CLIENT_DIRECTORY));

    return {
      MemberExpression: (node) => {
        const isCommand = Option.exists(referencePath(references, node), (path) => {
          return Array.contains(COMMAND_CONSTRUCTORS, path);
        });

        if (isIssuer || !isCommand) {
          return;
        }

        context.report({
          messageId: 'commandOutsideIssuer',
          node,
        });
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
