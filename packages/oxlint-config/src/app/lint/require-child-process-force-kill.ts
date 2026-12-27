import { defineRule } from 'vite-plus/lint/plugins';

import { lacksMakeOption, MAKE } from '../../shared/lib/effect/child-process-options.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * Requires `forceKillAfter` on every `ChildProcess.make` call and template (`` ChildProcess.make`…` ``). Without it,
 * closing the scope of a process that ignores `SIGTERM` waits for it with no time limit, so an interrupted or timed-out
 * run never ends. Options the rule cannot see into, a variable or a spread, are accepted: a spread is not followed to
 * its source, because the rule sees only the syntax tree, so `{ ...command.options }` passes and the options it copies
 * have to come from a command that this rule checked. In `make(command, args)` a name bound to an array (a `const` of
 * an array literal, or a binding typed as an array) is the arguments of the command, not its options, so
 * `forceKillAfter` is missing; a name the rule cannot resolve to an array is taken as options it cannot see into.
 */
export const requireChildProcessForceKill = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    const scope = {
      references,
      sourceCode: context.sourceCode,
    };

    return {
      CallExpression: (node) => {
        if (!lacksMakeOption(scope, node, FORCE_KILL_OPTION)) {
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
      missingForceKill:
        'Without `forceKillAfter`, stopping this process waits for it to exit with no time limit. Pass `{ forceKillAfter: PROCESS_GRACE }` (or `WRITE_GRACE` for a command that writes) from `@microeinhundert/effect-kit` in its options; a package that cannot import it passes a `Duration`.',
    },
    type: 'problem',
  },
});
