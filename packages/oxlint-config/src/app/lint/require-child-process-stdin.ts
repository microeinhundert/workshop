import { defineRule } from 'vite-plus/lint/plugins';

import { isPipeDestination, lacksMakeOption, MAKE } from '../../shared/lib/effect/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Option of `ChildProcess.make` that says what the child's standard input is connected to.
 */
const STDIN_OPTION = 'stdin';

/**
 * Requires `stdin` on every `ChildProcess.make` call and template (`` ChildProcess.make`…` ``). Left unset, the child
 * gets a pipe that nothing writes to or closes, so a child that reads its standard input (a tool that falls back to
 * prompting, `ffmpeg` waiting for a key) blocks and the run never ends. Pass `stdin: 'ignore'` where the child reads
 * nothing. Options the rule cannot see into, a variable or a spread, are accepted, as
 * `house/require-child-process-force-kill` accepts them: the rule sees only the syntax tree, so
 * `{ ...command.options }` passes and the options it copies have to come from a command that this rule checked. In
 * `make(command, args)` an argument that is an array written out, or a name bound to an array (a `const` of an array
 * literal, or a binding typed `string[]`, `readonly string[]` or `Array<T>`), is the arguments of the command, not its
 * options, so the options are missing; a name the rule cannot resolve to an array (an import, a parameter without a
 * type, a call) is taken as options it cannot see into and accepted.
 *
 * A command written in place as the destination of `ChildProcess.pipeTo` is accepted when it is piped into its stdin
 * (no `to` option, or `to: 'stdin'`, also when the options are held in a variable): the spawner replaces its stdin with
 * the output of the source, so what it sets is never used. With `to: 'fd3'` its stdin is its own and is reported. A
 * command bound to a name and piped later is not seen, and is reported.
 */
export const requireChildProcessStdin = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    const scope = {
      references,
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        if (!lacksMakeOption(scope, node, STDIN_OPTION) || isPipeDestination(scope, node)) {
          return;
        }

        context.report({
          messageId: 'missingStdin',
          node,
        });
      },
      TaggedTemplateExpression: (node) => {
        if (!isReferenceTo(references, node.tag, MAKE) || isPipeDestination(scope, node)) {
          return;
        }

        context.report({
          messageId: 'missingStdin',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require stdin on ChildProcess.make, so a child never waits on an input pipe that nothing closes.',
    },
    messages: {
      missingStdin: "Without `stdin`, this process gets an input pipe that nothing closes, so a child that reads its standard input blocks. Pass `{ stdin: 'ignore' }` in its options (or `'inherit'` or a stream where it reads input).",
    },
    type: 'problem',
  },
});
