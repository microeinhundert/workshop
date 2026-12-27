import { defineRule } from 'vite-plus/lint/plugins';

import { isSemaphoreConstruction } from '../../shared/lib/effect/semaphore-constructions.ts';
import { packageReferences } from '../../shared/lib/references.ts';

/**
 * Bans constructing a semaphore (`Semaphore.make`, `Semaphore.makeUnsafe`) in a package that bundles into a Worker: a
 * limit shared across requests is a fair permit line, since a `Semaphore` has no wait bound and no fairness across
 * requests, and a waiter it wakes from another request's context is dropped by workerd once that request has answered.
 * A package outside Workers does not enable the rule.
 */
export const noSemaphoreInWorkers = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (isSemaphoreConstruction(references, node)) {
          context.report({
            messageId: 'semaphoreConstruction',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow constructing a Semaphore in a package that bundles into a Worker; a limit shared across requests is a fair permit line.',
    },
    messages: {
      semaphoreConstruction:
        'A limit shared across Workers requests is taken through a fair permit line (permits, check interval, maximum wait and stale age; its `withPermit(busy)` fails with `busy()` when the wait is too long), not a `Semaphore`, which has no wait bound and no fairness across requests. A module in `scripts/` or `tooling/` is not checked by this rule and holds its own limit with a `Semaphore` (`const semaphore = yield* Semaphore.make(1);`), running each effect through `semaphore.withPermits(1)(effect)`; a source module that never runs in a Worker turns this rule off for the file in its package configuration, with the reason.',
    },
    type: 'problem',
  },
});
