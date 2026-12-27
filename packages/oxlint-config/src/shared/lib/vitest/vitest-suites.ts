import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../member-name.ts';
import { isReferenceTo, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { isLayerOpener, passedBooleanOption } from './vitest-testers.ts';

/**
 * Whether an identifier is the `describe` of `@effect/vitest`, imported under any local name, or the undeclared global
 * one Vitest installs.
 */
const isDescribe = (references: References, identifier: ESTree.IdentifierReference): boolean => {
  if (isReferenceTo(references, identifier, ['describe'])) {
    return true;
  }

  const declared = Option.filter(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });

  return identifier.name === 'describe' && Option.isNone(declared);
};

/**
 * Whether a callee opens a suite: `describe` or one of its variants (`describe.skip`, `describe.each(rows)`), or a
 * `layer(…)` block called with its layer (`layer(TestLayer)`, `it.layer(TestLayer)`).
 */
export const isSuiteCallee = (references: References, callee: ESTree.Expression | ESTree.Super): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return isDescribe(references, identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isSuiteCallee(references, member.object);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return isLayerOpener(references, call.callee) || isSuiteCallee(references, call.callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a `describe` variant sets its suite's concurrency by name: `describe.concurrent` runs its tests concurrently,
 * `describe.sequential` in sequence, and none for any other variant.
 */
const variantConcurrency = (member: ESTree.MemberExpression): Option.Option<boolean> => {
  return Match.value(memberName(member)).pipe(Match.when(Option.some('concurrent'), Function.constant(Option.some(true))), Match.when(Option.some('sequential'), Function.constant(Option.some(false))), Match.orElse(Option.none<boolean>));
};

/**
 * The concurrency a `describe` call gives its suite: `describe.concurrent(…)` and
 * `describe(name, { concurrent: true }, fn)` run it concurrently, `describe.sequential(…)` and `concurrent: false` in
 * sequence; none for a call that sets nothing, which inherits.
 */
export const describeConcurrency = (references: References, call: ESTree.CallExpression): Option.Option<boolean> => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.liftPredicate(member, () => {
        return member.object.type === 'Identifier' && isDescribe(references, member.object);
      }).pipe(Option.flatMap(variantConcurrency));
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.liftPredicate(identifier, (candidate) => {
        return isDescribe(references, candidate);
      }).pipe(
        Option.flatMap(() => {
          return Array.findFirst(call.arguments, (argument) => {
            return passedBooleanOption(argument, 'concurrent');
          });
        }),
      );
    }),
    Match.orElse(Option.none<boolean>),
  );
};
