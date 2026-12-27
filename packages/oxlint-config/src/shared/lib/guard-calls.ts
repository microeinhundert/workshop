import { Array, Match, Option, pipe, Predicate } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from './identifier-name.ts';
import { memberName } from './member-name.ts';
import { unwrapParentheses } from './typed-wrappers.ts';

/**
 * A call of a guard on the parameter of the arrow function around it: the guard as written, and the parameter field
 * the guard is applied to, when it is not the parameter itself.
 */
export interface GuardCall {
  readonly callee: string;
  readonly field: Option.Option<string>;
}

/**
 * The names that read as a guard: `isFoo`, `hasFoo`.
 */
const GUARD_NAME = /^(?:has|is)[A-Z]/u;

/**
 * The name a callee ends with: `isFoo` of `isFoo` and of `Predicate.isFoo`.
 */
const calleeName = (callee: ESTree.Expression | ESTree.Super): Option.Option<string> => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return memberName(member);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The field of the parameter an argument reads: `value.name` of the parameter `value`.
 */
const fieldOf = (argument: ESTree.Argument, parameter: string): Option.Option<Option.Option<string>> => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.liftPredicate(Option.none<string>(), () => {
        return name === parameter;
      });
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.map(
        Option.filter(memberName(member), () => {
          return Option.contains(identifierName(member.object), parameter);
        }),
        Option.some,
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a callee is a method of the parameter: `value.isFoo`.
 */
const isMemberOfParameter = (callee: ESTree.Expression | ESTree.Super, parameter: string): boolean => {
  return callee.type === 'MemberExpression' && Option.contains(identifierName(callee.object), parameter);
};

/**
 * Whether a callee ends with a name that reads as a guard.
 */
const isGuardName = (callee: ESTree.Expression | ESTree.Super): boolean => {
  return Option.exists(calleeName(callee), (name) => {
    return GUARD_NAME.test(name);
  });
};

/**
 * The guard call an expression is when it applies a guard (a name like `isFoo`) to the parameter or one of its fields.
 */
export const guardCallOn = (context: Context, expression: ESTree.Expression, parameter: string): Option.Option<GuardCall> => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return pipe(
        Option.liftPredicate(call.arguments, (passed) => {
          return Predicate.isTupleOf(passed, 1) && !call.optional;
        }),
        Option.flatMap(Array.head),
        Option.flatMap((argument) => {
          return fieldOf(argument, parameter);
        }),
        Option.filter(() => {
          return !isMemberOfParameter(call.callee, parameter) && isGuardName(call.callee);
        }),
        Option.map((field) => {
          return {
            callee: context.sourceCode.getText(call.callee),
            field,
          };
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
