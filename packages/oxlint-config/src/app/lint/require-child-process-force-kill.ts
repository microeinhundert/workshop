import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Option of `ChildProcess.make` that bounds how long stopping the process may take.
 */
const FORCE_KILL_OPTION = 'forceKillAfter';

/**
 * Whether an object property is written as `forceKillAfter`.
 */
const isForceKillProperty = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  if (property.type !== 'Property' || property.computed) {
    return false;
  }

  return property.key.type === 'Identifier' && property.key.name === FORCE_KILL_OPTION;
};

/**
 * Whether a call argument is an options literal that sets `forceKillAfter`.
 */
const setsForceKill = (argument: ESTree.CallExpression['arguments'][number]): boolean => {
  return argument.type === 'ObjectExpression' && Array.some(argument.properties, isForceKillProperty);
};

/**
 * Requires `forceKillAfter` on every `ChildProcess.make` call. Without it, closing the scope of a process that
 * ignores `SIGTERM` waits for it with no time limit, so an interrupted or timed-out run never ends.
 */
export const requireChildProcessForceKill = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/process');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['ChildProcess.make']) || Array.some(node.arguments, setsForceKill)) {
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
