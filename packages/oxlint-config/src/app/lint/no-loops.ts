import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Bans loop statements. A loop walks data by mutating a cursor or state outside it; Effect's data modules derive the
 * result instead, and `Effect.forEach` or `Stream` carry effectful iteration with its concurrency and interruption.
 */
export const noLoops = defineRule({
  create: (context) => {
    /**
     * Reports a loop statement.
     */
    const report = (node: ESTree.Node) => {
      context.report({
        messageId: 'loop',
        node,
      });
    };

    return {
      DoWhileStatement: report,
      ForInStatement: report,
      ForOfStatement: report,
      ForStatement: report,
      WhileStatement: report,
    };
  },
  meta: {
    docs: {
      description: 'Disallow loop statements; iterate with Effect data modules, Effect.forEach or Stream.',
    },
    messages: {
      loop: 'Replace the loop with a function of `Array`, `Record` or `Iterable` of `effect` (`Array.forEach`, `Array.map`, `Array.reduce`); in an effect use `Effect.forEach`, `Effect.repeat` with a `Schedule`, or a `Stream`.',
    },
    type: 'problem',
  },
});
