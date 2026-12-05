import { Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo } from './references.ts';
import type { Scope } from './result-functions.ts';

/**
 * Whether an expression is an `Effect.gen(…)` call, or a `.pipe(…)` or `pipe(…)` of one: a constant effect, not a function that
 * builds one.
 */
export const isEffectGenValue = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.match(pipeCall(scope.references, call), {
        onNone: () => {
          return isReferenceTo(scope.references, call.callee, ['Effect.gen']);
        },
        onSome: ({ value }) => {
          return isEffectGenValue(scope, value);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};
