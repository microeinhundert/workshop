import { defineRule } from 'vite-plus/lint/plugins';

import { lacksMakeOption, MAKE } from '../../shared/lib/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Option of `ChildProcess.make` that says what the child's standard input is connected to.
 */
const STDIN_OPTION = 'stdin';

/**
 * Requires `stdin` on every `ChildProcess.make` call and template (`` ChildProcess.make`…` ``). Left unset, the child
 * gets a pipe that nothing writes to or closes, so a child that reads its standard input (a tool that falls back to
 * prompting, `ffmpeg` waiting for a key) blocks and the run never ends. Pass `stdin: 'ignore'` where the child reads
 * nothing. Options the rule cannot see into, a variable or a spread, are accepted, as `studio/require-child-process-force-kill`
 * accepts them: the rule sees only the syntax tree, so `{ ...command.options }` passes and the options it copies have to
 * come from a command that this rule checked.
 */
export const requireChildProcessStdin = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    return {
      CallExpression: (node) => {
        if (!lacksMakeOption(references, node, STDIN_OPTION)) {
          return;
        }

        context.report({
          messageId: 'missingStdin',
          node,
        });
      },
      TaggedTemplateExpression: (node) => {
        if (!isReferenceTo(references, node.tag, MAKE)) {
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
