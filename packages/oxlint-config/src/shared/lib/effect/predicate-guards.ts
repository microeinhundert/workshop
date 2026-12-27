import { Array, Function, HashMap, Match, Option, pipe, Predicate, String } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { globalReferences, referencePath } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { unwrapParentheses } from '../typed-wrappers.ts';

/**
 * A comparison of a value with `null` or `undefined`: the compared source, the guard that stands for it and for its
 * negation, and whether the operator holds when the value is that one.
 */
export interface Absence {
  readonly guard: string;
  readonly holds: boolean;
  readonly subject: string;
}

/**
 * A `typeof` comparison against the string `object`: the compared source and whether the operator holds.
 */
export interface ObjectTypeof {
  readonly holds: boolean;
  readonly subject: string;
}

/**
 * The `typeof` results that `effect/Predicate` has a guard for, with the guard. `object` has none alone, and
 * `undefined` probes a binding that may not exist, which no guard can.
 */
const TYPEOF_GUARDS = HashMap.make(['bigint', 'isBigInt'], ['boolean', 'isBoolean'], ['function', 'isFunction'], ['number', 'isNumber'], ['string', 'isString'], ['symbol', 'isSymbol']);

/**
 * The classes `effect/Predicate` has a guard for, with the guard. `Promise` has none: `isPromise` checks for a callable
 * `then` and `catch`, so it admits objects that are no `Promise`, and `instanceof Promise` is the stricter check; the
 * guard for any thenable is `isPromiseLike`. That of `Error` is the {@link ERROR_GUARD}.
 */
const INSTANCEOF_GUARDS = HashMap.make(['Date', 'isDate'], ['Error', 'isError'], ['Map', 'isMap'], ['RegExp', 'isRegExp'], ['Set', 'isSet']);

/**
 * The guard of an error. In source `house/no-predicate-is-error` reports it: what is asked there was thrown and may be
 * anything, so `thrownError` of `@microeinhundert/effect-kit` asks in its place.
 */
export const ERROR_GUARD = 'Predicate.isError';

/**
 * The guards for a comparison with an absent value, by the value compared with (`nullish` for a loose comparison).
 */
const ABSENCE_GUARDS = HashMap.make(['null', 'isNull'], ['nullish', 'isNullish'], ['undefined', 'isUndefined']);

/**
 * The equality operators, with whether each holds when the operands are equal.
 */
const EQUALITY = HashMap.make(['!=', false], ['!==', false], ['==', true], ['===', true]);

/**
 * The call of a guard, negated when the check holds for the other values.
 */
export const callOf = (guard: string, holds: boolean): string => {
  if (holds) {
    return `Predicate.${guard}`;
  }

  return `!Predicate.${guard}`;
};

/**
 * Whether an identifier names no binding of the module: a global of the environment, or one that may not exist at all.
 */
const isUndeclared = (context: Context, identifier: ESTree.IdentifierReference): boolean => {
  return !Option.exists(resolveVariable(context.sourceCode, identifier), ({ defs }) => {
    return Array.isReadonlyArrayNonEmpty(defs);
  });
};

/**
 * Whether a `typeof` comparison probes a name that no binding declares (`typeof process`, `typeof Bun`), which only
 * `typeof` can do without throwing.
 */
const probesUndeclared = (context: Context, node: ESTree.BinaryExpression): boolean => {
  return Match.value(node.left).pipe(
    Match.discriminator('type')('UnaryExpression', ({ argument }) => {
      return argument.type === 'Identifier' && isUndeclared(context, argument);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an identifier named `undefined` is the global one, no binding of the module.
 */
const isGlobalUndefined = (context: Context, identifier: ESTree.IdentifierReference): boolean => {
  return identifier.name === 'undefined' && isUndeclared(context, identifier);
};

/**
 * Whether a unary expression applies `void`.
 */
const isVoidOperator: Predicate.Predicate<ESTree.UnaryExpression> = ({ operator }) => {
  return operator === 'void';
};

/**
 * Whether a unary expression has the literal `0` as its argument.
 */
const hasZeroArgument: Predicate.Predicate<ESTree.UnaryExpression> = ({ argument }) => {
  return argument.type === 'Literal' && argument.value === 0;
};

/**
 * Whether an expression is `void 0`.
 */
const isVoidZero: Predicate.Predicate<ESTree.UnaryExpression> = pipe(isVoidOperator, Predicate.and(hasZeroArgument));

/**
 * Which absent value an expression is: the `null` literal, `undefined` or `void 0`.
 */
const absentValue = (context: Context, expression: ESTree.Expression): Option.Option<string> => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.discriminator('type')('Literal', ({ raw }) => {
      return Option.liftPredicate('null', () => {
        return raw === 'null';
      });
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.liftPredicate('undefined', () => {
        return isGlobalUndefined(context, identifier);
      });
    }),
    Match.discriminator('type')('UnaryExpression', (unary) => {
      return Option.liftPredicate('undefined', () => {
        return isVoidZero(unary);
      });
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * The comparison of a value with `null` or `undefined` that a binary expression is, with the value it compares.
 */
export const absenceOf = (context: Context, node: ESTree.BinaryExpression): Option.Option<Absence> => {
  const left = absentValue(context, node.left);
  const subject = Option.isSome(left) ? node.right : node.left;
  const isStrict = node.operator.length === 3;

  return Option.flatMap(HashMap.get(EQUALITY, node.operator), (holds) => {
    return Option.flatMap(
      Option.orElse(left, () => {
        return absentValue(context, node.right);
      }),
      (absent) => {
        return Option.map(HashMap.get(ABSENCE_GUARDS, isStrict ? absent : 'nullish'), (guard) => {
          return {
            guard,
            holds,
            subject: context.sourceCode.getText(subject),
          };
        });
      },
    );
  });
};

/**
 * The string a `typeof` comparison compares the result with.
 */
const typeofResult = (node: ESTree.BinaryExpression): Option.Option<string> => {
  return Match.value(node.right).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Option.liftPredicate(`${value}`, () => {
        return node.left.type === 'UnaryExpression' && node.left.operator === 'typeof';
      });
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * The `typeof` comparison against `object` that a binary expression is.
 */
export const objectTypeofOf = (context: Context, node: ESTree.BinaryExpression): Option.Option<ObjectTypeof> => {
  return Match.value(node.left).pipe(
    Match.discriminator('type')('UnaryExpression', ({ argument }) => {
      return Option.flatMap(HashMap.get(EQUALITY, node.operator), (holds) => {
        return Option.liftPredicate(
          {
            holds,
            subject: context.sourceCode.getText(argument),
          },
          () => {
            return Option.contains(typeofResult(node), 'object');
          },
        );
      });
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * The call of the guard a `typeof` comparison stands for, negated for the other operators.
 */
const typeofCall = (node: ESTree.BinaryExpression): Option.Option<string> => {
  return Option.flatMap(HashMap.get(EQUALITY, node.operator), (holds) => {
    return pipe(
      typeofResult(node),
      Option.flatMap((result) => {
        return HashMap.get(TYPEOF_GUARDS, result);
      }),
      Option.map((guard) => {
        return callOf(guard, holds);
      }),
    );
  });
};

/**
 * The guard a `typeof` comparison against one of the `TYPEOF_GUARDS` stands for.
 */
const typeofGuard = (context: Context, node: ESTree.BinaryExpression): Option.Option<string> => {
  return Option.flatMap(
    Option.liftPredicate(node, () => {
      return !probesUndeclared(context, node);
    }),
    typeofCall,
  );
};

/**
 * The guard of an `instanceof` one of the global classes `effect/Predicate` has a guard for.
 */
const instanceofGuard = (context: Context, node: ESTree.BinaryExpression): Option.Option<string> => {
  return pipe(
    referencePath(globalReferences(context.sourceCode), node.right),
    Option.flatMap((path) => {
      return HashMap.get(INSTANCEOF_GUARDS, path);
    }),
    Option.map((guard) => {
      return `Predicate.${guard}`;
    }),
  );
};

/**
 * The call of the guard of an absent value, or of its negation: `isNull` or `isNotNull`.
 */
const absenceCall = (guard: string, holds: boolean): string => {
  if (holds) {
    return `Predicate.${guard}`;
  }

  return `Predicate.${pipe(guard, String.replace('is', 'isNot'))}`;
};

/**
 * The guard a binary expression stands for: a comparison with null or undefined, a `typeof` comparison,
 * `'key' in value` or `instanceof` one of the classes `effect/Predicate` has a guard for.
 */
export const binaryGuard = (context: Context, node: ESTree.BinaryExpression): Option.Option<string> => {
  return Match.value(node.operator).pipe(
    Match.when('in', () => {
      return Option.liftPredicate("Predicate.hasProperty(value, 'key')", () => {
        return node.left.type === 'Literal' || node.left.type === 'TemplateLiteral';
      });
    }),
    Match.when('instanceof', () => {
      return instanceofGuard(context, node);
    }),
    Match.orElse(() => {
      return pipe(
        absenceOf(context, node),
        Option.map(({ guard, holds }) => {
          return absenceCall(guard, holds);
        }),
        Option.orElse(() => {
          return typeofGuard(context, node);
        }),
      );
    }),
  );
};
