import { Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { isReferenceTo } from './references.ts';
import type { Scope } from './result-functions.ts';

/**
 * The receiver of a `.pipe(…)` callee, the effect it continues; none for any other callee.
 */
const pipedFrom = (callee: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(callee).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.liftPredicate(member.object, () => {
        return Option.exists(memberName(member), (name) => {
          return name === 'pipe';
        });
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether an expression is an `Effect.gen(…)` call, or a `.pipe(…)` of one: a constant effect, not a function that
 * builds one.
 */
export const isEffectGenValue = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return Option.match(pipedFrom(callee), {
        onNone: () => {
          return isReferenceTo(scope.references, callee, ['Effect.gen']);
        },
        onSome: (receiver) => {
          return isEffectGenValue(scope, receiver);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};
