import { Array, Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

/**
 * Whether a node reads a fiber-forking function of `Effect`, such as `Effect.forkScoped`.
 */
const isEffectFork = (node: ESTree.Node): boolean => {
  return Option.exists(qualifiedMemberName(node), String.startsWith('Effect.fork'));
};

/**
 * Whether a node is a call that constructs a layer, such as `Layer.effectDiscard(…)`.
 */
const isLayerConstruction = (node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && Option.exists(qualifiedMemberName(node.callee), String.startsWith('Layer.'));
};

/**
 * Bans forking a fiber while a layer is built. Such a fiber lives as long as the runtime, between and across
 * requests; work that reacts to an event runs in the request that causes it instead.
 */
export const noForkInLayer = defineRule({
  create: (context) => {
    return {
      MemberExpression: (node) => {
        if (!isEffectFork(node) || !Array.some(ancestorsBelowProgram(node), isLayerConstruction)) {
          return;
        }

        context.report({
          messageId: 'forkInLayer',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow forking fibers inside layer construction, which leaves a background fiber in the runtime.',
    },
    messages: {
      forkInLayer: 'A fiber forked while a layer is built runs for the lifetime of the runtime, outside every request. Do the work in the request that causes it.',
    },
    type: 'problem',
  },
});
