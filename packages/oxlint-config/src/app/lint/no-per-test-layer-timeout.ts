import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName } from '../../shared/lib/static-name.ts';
import { isLayerOpener, passesTrueOption, vitestReferences } from '../../shared/lib/vitest/vitest-testers.ts';

/**
 * The `timeout` member of the options object literal of a `layer(layer, options)` call, if it has one.
 */
const timeoutMembers = (opening: ESTree.CallExpression): readonly ESTree.Node[] => {
  const options = opening.arguments[1];

  if (options?.type !== 'ObjectExpression') {
    return [];
  }

  return Array.filter(options.properties, (member) => {
    return member.type === 'Property' && Option.contains(staticKeyName(member), 'timeout');
  });
};

/**
 * Bans a `timeout` on a `layer(…)` block of `@effect/vitest` that passes `buildPerTest: true`: such a block builds its
 * layer inside each case and never reads the option, so its cases run under Vitest's default of 5 s whatever it says.
 * A case that needs longer takes the timeout as the third argument of its `it.effect`.
 */
export const noPerTestLayerTimeout = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isLayerOpener(references, node.callee) || !passesTrueOption(node, 'buildPerTest')) {
          return;
        }

        Array.forEach(timeoutMembers(node), (member) => {
          context.report({
            messageId: 'ignoredTimeout',
            node: member,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a timeout on a layer(…) block of @effect/vitest that builds per test, which never reads it.',
    },
    messages: {
      ignoredTimeout: "`@effect/vitest` ignores `timeout` on a `layer(…)` block with `buildPerTest: true`: its cases run under Vitest's default timeout. Pass the timeout to each case as the third argument of `it.effect(name, body, timeout)`.",
    },
    type: 'problem',
  },
});
