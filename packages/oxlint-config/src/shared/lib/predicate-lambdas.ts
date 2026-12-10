import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from './effect-source-scope.ts';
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
 * Whether a function takes exactly one parameter, which may be a rest parameter.
 */
export const takesOneParameter: Predicate.Predicate<ESTree.ArrowFunctionExpression | ESTree.Function> = ({ params }) => {
  return Predicate.isTupleOf(params, 1);
};

/**
 * Whether an arrow function is not `async`.
 */
const isSynchronous: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ async }) => {
  return !async;
};

/**
 * Whether an arrow function declares no return type.
 */
const hasNoReturnType: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ returnType }) => {
  return Predicate.isNullish(returnType);
};

/**
 * Whether an arrow function declares no return type, or declares `boolean`; a type predicate narrows to a type of its
 * own, which a bare guard in its place would not.
 */
const returnsPlainBoolean: Predicate.Predicate<ESTree.ArrowFunctionExpression> = ({ returnType }) => {
  return Predicate.isNullish(returnType) || returnType.typeAnnotation.type === 'TSBooleanKeyword';
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and its
 * return type, declared or not, is one `returns` allows.
 */
const soleParameterWith = (arrow: ESTree.ArrowFunctionExpression, returns: Predicate.Predicate<ESTree.ArrowFunctionExpression>): Option.Option<string> => {
  return pipe(
    Array.head(arrow.params),
    Option.filter(() => {
      return pipe(takesOneParameter, Predicate.and(isSynchronous), Predicate.and(returns))(arrow);
    }),
    Option.flatMap(identifierName),
  );
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and it
 * declares no return type.
 */
export const soleParameter = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return soleParameterWith(arrow, hasNoReturnType);
};

/**
 * The parameter an arrow function takes alone, when it is a plain identifier, the function is not `async` and it
 * declares no return type or `boolean`, never a type predicate.
 */
export const booleanSoleParameter = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return soleParameterWith(arrow, returnsPlainBoolean);
};

/**
 * The argument of the one `return` of a block.
 */
const soleReturn = (statements: readonly ESTree.Statement[]): Option.Option<ESTree.Expression> => {
  return pipe(
    Option.liftPredicate(statements, (list) => {
      return Predicate.isTupleOf(list, 1);
    }),
    Option.flatMap(Array.head),
    Option.flatMap((statement) => {
      return Match.value(statement).pipe(
        Match.discriminator('type')('ReturnStatement', ({ argument }) => {
          return Option.fromNullishOr(argument);
        }),
        Match.orElse(Function.constant(Option.none())),
      );
    }),
  );
};

/**
 * The expression an arrow function or function expression returns: its expression body, or the argument of the one
 * `return` of its block.
 */
export const returnedExpression = (arrow: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<ESTree.Expression> => {
  return Option.flatMap(Option.fromNullishOr(arrow.body), (lambdaBody) => {
    return Match.value(lambdaBody).pipe(
      Match.discriminator('type')('BlockStatement', ({ body }) => {
        return soleReturn(body);
      }),
      Match.orElse((expression) => {
        return Option.some(expression);
      }),
    );
  });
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
