import { Array, Function, HashMap, Match, Option, pipe, String } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { unwrapParentheses } from '../shared/parentheses.ts';
import { resolveVariable } from '../shared/scope.ts';

/**
 * A comparison of a value with `null` or `undefined`: the compared source, the guard that stands for it and for its
 * negation, and whether the operator holds when the value is that one.
 */
interface Absence {
  readonly guard: string;
  readonly holds: boolean;
  readonly subject: string;
}

/**
 * A `typeof` comparison against the string `object`: the compared source and whether the operator holds.
 */
interface ObjectTypeof {
  readonly holds: boolean;
  readonly subject: string;
}

/**
 * The `typeof` results that `effect/Predicate` has a guard for, with the guard. `object` has none alone, and `undefined`
 * probes a binding that may not exist, which no guard can.
 */
const TYPEOF_GUARDS = HashMap.make(['bigint', 'isBigInt'], ['boolean', 'isBoolean'], ['function', 'isFunction'], ['number', 'isNumber'], ['string', 'isString'], ['symbol', 'isSymbol']);

/**
 * The classes `effect/Predicate` has a guard for, with the guard (`isPromise` also admits thenables).
 */
const INSTANCEOF_GUARDS = HashMap.make(['Date', 'isDate'], ['Error', 'isError'], ['Map', 'isMap'], ['Promise', 'isPromise'], ['RegExp', 'isRegExp'], ['Set', 'isSet']);

/**
 * The guards for a comparison with an absent value, by the value compared with (`nullish` for a loose comparison).
 */
const ABSENCE_GUARDS = HashMap.make(['null', 'isNull'], ['nullish', 'isNullish'], ['undefined', 'isUndefined']);

/**
 * The guards a loose or strict comparison with an absent value can stand for in a pair.
 */
const NULL_OR_UNDEFINED = ['isNull', 'isUndefined'];

/**
 * The equality operators, with whether each holds when the operands are equal.
 */
const EQUALITY = HashMap.make(['!=', false], ['!==', false], ['==', true], ['===', true]);

/**
 * The call of a guard, negated when the check holds for the other values.
 */
const callOf = (guard: string, holds: boolean): string => {
  return Match.value(holds).pipe(
    Match.when(true, () => {
      return `Predicate.${guard}`;
    }),
    Match.orElse(() => {
      return `!Predicate.${guard}`;
    }),
  );
};

/**
 * Whether an identifier named `undefined` is the global one, no binding of the module.
 */
const isGlobalUndefined = (context: Context, identifier: ESTree.IdentifierReference): boolean => {
  const isDeclared = Option.exists(resolveVariable(context.sourceCode, identifier), ({ defs }) => {
    return defs.length > 0;
  });

  return identifier.name === 'undefined' && !isDeclared;
};

/**
 * Whether an expression is `void 0`.
 */
const isVoidZero = ({ argument, operator }: ESTree.UnaryExpression): boolean => {
  return operator === 'void' && argument.type === 'Literal' && argument.value === 0;
};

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
const absenceOf = (context: Context, node: ESTree.BinaryExpression): Option.Option<Absence> => {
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
const objectTypeofOf = (context: Context, node: ESTree.BinaryExpression): Option.Option<ObjectTypeof> => {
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
 * The guard a `typeof` comparison against one of the `TYPEOF_GUARDS` stands for.
 */
const typeofGuard = (node: ESTree.BinaryExpression): Option.Option<string> => {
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
 * Whether an expression is an identifier reference.
 */
const isIdentifierReference = (expression: ESTree.Expression): expression is ESTree.IdentifierReference => {
  return expression.type === 'Identifier';
};

/**
 * The guard of an `instanceof` one of the classes `effect/Predicate` has a guard for.
 */
const instanceofGuard = (node: ESTree.BinaryExpression): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(node.right, isIdentifierReference),
    Option.flatMap(({ name }) => {
      return HashMap.get(INSTANCEOF_GUARDS, name);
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
  return Match.value(holds).pipe(
    Match.when(true, () => {
      return `Predicate.${guard}`;
    }),
    Match.orElse(() => {
      return `Predicate.${pipe(guard, String.replace('is', 'isNot'))}`;
    }),
  );
};

/**
 * The guard a binary expression stands for: a comparison with null or undefined, a `typeof` comparison, `'key' in value`
 * or `instanceof` one of the classes `effect/Predicate` has a guard for.
 */
export const binaryGuard = (context: Context, node: ESTree.BinaryExpression): Option.Option<string> => {
  return Match.value(node.operator).pipe(
    Match.when('in', () => {
      return Option.liftPredicate('Predicate.hasProperty(value, key)', () => {
        return node.left.type === 'Literal' || node.left.type === 'TemplateLiteral';
      });
    }),
    Match.when('instanceof', () => {
      return instanceofGuard(node);
    }),
    Match.orElse(() => {
      return pipe(
        absenceOf(context, node),
        Option.map(({ guard, holds }) => {
          return absenceCall(guard, holds);
        }),
        Option.orElse(() => {
          return typeofGuard(node);
        }),
      );
    }),
  );
};

/**
 * The binary expression an operand of a logical expression is, through parentheses.
 */
const asBinary = (expression: ESTree.Expression): Option.Option<ESTree.BinaryExpression> => {
  return Option.liftPredicate(unwrapParentheses(expression), (unwrapped): unwrapped is ESTree.BinaryExpression => {
    return unwrapped.type === 'BinaryExpression';
  });
};

/**
 * Whether two comparisons with absent values together say nullish: the same value is compared with `null` and with
 * `undefined`, both strictly and both for (`||`) or both against (`&&`).
 */
const isNullishPair = (first: Absence, second: Absence, isAnd: boolean): boolean => {
  const areCounterparts = first.subject === second.subject && first.guard !== second.guard;

  return (
    areCounterparts &&
    Array.every([first, second], ({ guard, holds }) => {
      return holds === !isAnd && Array.contains(NULL_OR_UNDEFINED, guard);
    })
  );
};

/**
 * Whether a `typeof` comparison against `object` and a comparison with `null` together say object-or-array.
 */
const isObjectProbe = (typed: ObjectTypeof, absence: Absence, isAnd: boolean): boolean => {
  const isSameCheck = typed.subject === absence.subject && typed.holds === isAnd;

  return isSameCheck && absence.guard === 'isNull' && absence.holds === !isAnd;
};

/**
 * The guard of a pair that says nullish: the negated one for `&&` of two `!==` comparisons.
 */
const nullishCall = (isAnd: boolean): string => {
  return Match.value(isAnd).pipe(Match.when(true, Function.constant('Predicate.isNotNullish')), Match.orElse(Function.constant('Predicate.isNullish')));
};

/**
 * Whether the operands of a logical expression compare one value with `null` and with `undefined`.
 */
const isNullishOperands = (context: Context, operands: Option.Option<readonly [ESTree.BinaryExpression, ESTree.BinaryExpression]>, isAnd: boolean): boolean => {
  return Option.exists(
    Option.flatMap(operands, ([left, right]) => {
      return Option.all([absenceOf(context, left), absenceOf(context, right)]);
    }),
    ([first, second]) => {
      return isNullishPair(first, second, isAnd);
    },
  );
};

/**
 * Whether the operands of a logical expression are a `typeof` comparison against `object` and a comparison with `null`.
 */
const isObjectOperands = (context: Context, operands: Option.Option<readonly [ESTree.BinaryExpression, ESTree.BinaryExpression]>, isAnd: boolean): boolean => {
  return Option.exists(
    Option.flatMap(operands, ([left, right]) => {
      return Option.firstSomeOf([Option.all([objectTypeofOf(context, left), absenceOf(context, right)]), Option.all([objectTypeofOf(context, right), absenceOf(context, left)])]);
    }),
    ([typed, absence]) => {
      return isObjectProbe(typed, absence, isAnd);
    },
  );
};

/**
 * The guard that both operands of a logical expression together stand for: `x === null || x === undefined`,
 * `x !== null && x !== undefined` and `typeof x === 'object' && x !== null`, in either order.
 */
export const pairedGuard = (context: Context, node: ESTree.LogicalExpression): Option.Option<string> => {
  const isAnd = node.operator === '&&';
  const operands = Option.all([asBinary(node.left), asBinary(node.right)]);

  return Match.value({
    isNullish: isNullishOperands(context, operands, isAnd),
    isObject: isObjectOperands(context, operands, isAnd),
  }).pipe(
    Match.when(
      {
        isNullish: true,
      },
      () => {
        return Option.some(nullishCall(isAnd));
      },
    ),
    Match.when(
      {
        isObject: true,
      },
      () => {
        return Option.some(callOf('isObjectOrArray', isAnd));
      },
    ),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * Whether a binary expression is one half of a pair a logical expression reports as a whole.
 */
export const isPairHalf = (context: Context, node: ESTree.BinaryExpression): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return Option.isSome(pairedGuard(context, logical));
    }),
    Match.orElse(Function.constFalse),
  );
};
