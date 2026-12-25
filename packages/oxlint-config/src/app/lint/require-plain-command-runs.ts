import { Array, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { propertyValue } from '../../shared/lib/property-value.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * The function that runs a command on arguments it is given.
 */
const RUN_WITH = ['Command.runWith'];

/**
 * The formatter whose colours its caller decides.
 */
const DEFAULT_FORMATTER = ['CliOutput.defaultFormatter'];

/**
 * Whether a call says that its runs print no errors: `renderErrors: false`.
 */
const isSilent = (call: ESTree.CallExpression): boolean => {
  return pipe(
    call.arguments,
    Array.filter(isNodeOfType('ObjectExpression')),
    Array.some((options) => {
      return Option.exists(propertyValue(options, 'renderErrors'), (value) => {
        return value.type === 'Literal' && value.value === false;
      });
    }),
  );
};

/**
 * Whether the file builds a formatter of its own anywhere.
 */
const namesFormatter = ({ sourceCode }: Context, references: References): boolean => {
  return holdsNode(sourceCode.ast, sourceCode.visitorKeys, (node) => {
    return isReferenceTo(references, node, DEFAULT_FORMATTER);
  });
};

/**
 * Requires a test that runs a command in its own process (`Command.runWith`) to decide the formatter it prints under:
 * the default one follows the terminal and `FORCE_COLOR`, so the text a test reads would too. Test-kit's `commandRuns`
 * prints without colours; a file that names `CliOutput.defaultFormatter`, and runs that print no errors
 * (`renderErrors: false`), are left alone.
 */
export const requirePlainCommandRuns = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect/cli');

    return {
      CallExpression: (node) => {
        const runs = isReferenceTo(references, node.callee, RUN_WITH);

        if (!runs || isSilent(node) || namesFormatter(context, references)) {
          return;
        }

        context.report({
          messageId: 'colouredRuns',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a test that runs a command to print without colours, with commandRuns of test-kit or a formatter of its own.',
    },
    messages: {
      colouredRuns:
        'These runs print the help and the errors under the formatter of the terminal, whose colours change with `FORCE_COLOR`, so an assertion on the text passes on one machine and fails on another. Run the command with `commandRuns(command)` of `@microeinhundert/test-kit`, which prints without colours, or provide `CliOutput.defaultFormatter({ colors: false })` as the `CliOutput.Formatter`.',
    },
    type: 'problem',
  },
});
