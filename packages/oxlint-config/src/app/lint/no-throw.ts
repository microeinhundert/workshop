import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Bans `throw` in application source: a failure a caller can meet is a tagged error value in the error channel, and a
 * defect is raised with `Effect.die` where a comment states the invariant it guards, so no failure leaves the typed
 * channel as an exception.
 */
export const noThrow = defineRule({
  create: (context) => {
    return {
      ThrowStatement: (node) => {
        context.report({
          messageId: 'throw',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `throw`; failures travel in the error channel as tagged error values.',
    },
    messages: {
      throw:
        'A thrown exception escapes the typed error channel. Fail with a tagged error value (`Effect.fail`, `Result.fail`, `yield* new Failure(…)`), or raise a defect with `Effect.die` for a broken invariant and say in a comment why correct composition cannot reach it.',
    },
    type: 'problem',
  },
});
