import { Function, Match } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isEffectFnCall } from '../../shared/lib/effect-fn-body.ts';
import { isPipeMethod } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The package whose `Effect` module defines `Effect.fn`.
 */
const EFFECT = 'effect';

/**
 * Bans `.pipe` on a function built by `Effect.fn`: that function has no `.pipe`, so the call is a type error and throws
 * at runtime. `Effect.fn` takes its combinators as extra arguments after the body
 * (`Effect.fn('Mailer.send')(function* …, Effect.mapError(toMailerError))`), and they apply to each call's effect
 * inside its span.
 */
export const noEffectFnPipe = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, EFFECT);

    return {
      MemberExpression: (node) => {
        if (!isPipeMethod(node) || !isEffectFnCall(references, node.object)) {
          return;
        }

        context.report({
          messageId: 'fnPipe',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `.pipe` on an `Effect.fn` function; pass its combinators as extra arguments.',
    },
    messages: {
      fnPipe:
        "Pass these combinators to `Effect.fn` as extra arguments after the body (`Effect.fn('Owner.name')(function* …, Effect.mapError(toFailure))`), so they apply to each call's effect inside its span. The function `Effect.fn` returns has no `.pipe`: calling it is a type error and throws at runtime.",
    },
    type: 'problem',
  },
});
