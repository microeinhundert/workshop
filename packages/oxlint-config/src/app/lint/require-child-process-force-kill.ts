import { defineRule } from 'vite-plus/lint/plugins';

import { lacksMakeOption, MAKE } from '../../shared/lib/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * Requires `forceKillAfter` on every `ChildProcess.make` call and template (`` ChildProcess.make`…` ``). Without it,
 * closing the scope of a process that ignores `SIGTERM` waits for it with no time limit, so an interrupted or timed-out
 * run never ends. Options the rule cannot see into, a variable or a spread, are accepted: a spread is not followed to its source, because the rule sees only the syntax tree, so `{ ...command.options }` passes and the options it copies have to come from a command that this rule checked.
 */
export const requireChildProcessForceKill = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    return {
      CallExpression: (node) => {
        if (!lacksMakeOption(references, node, FORCE_KILL_OPTION)) {
          return;
        }

        context.report({
          messageId: 'missingForceKill',
          node,
        });
      },
      TaggedTemplateExpression: (node) => {
        if (!isReferenceTo(references, node.tag, MAKE)) {
          return;
        }

        context.report({
          messageId: 'missingForceKill',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require forceKillAfter on ChildProcess.make, so stopping a process has a time limit.',
    },
    messages: {
      missingForceKill: 'Without `forceKillAfter`, stopping this process waits for it to exit with no time limit. Pass `{ forceKillAfter: Duration… }` in its options.',
    },
    type: 'problem',
  },
});
