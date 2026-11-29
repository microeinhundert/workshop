import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { Argument, ArrowFunctionExpression, CallExpression, Function as FunctionNode, PrivateIdentifier } from 'oxc-parser';

import { identifierName } from './effect-source-scope.ts';
import { isIdentifierNamed } from './identifier-named.ts';

/**
 * What the body of a `dual` predicate proves about a data-first call, read from its syntax tree:
 *
 * - `count`: `args.length >= N` (or the number `N` given to `dual`), so a call of at least N arguments is data-first;
 * - `functionAt`: `typeof args[N] === "function"`, so a call whose argument N is a function expression is data-first;
 * - `firstArgument`: `isX(args[0])`, so a call whose first argument is a value of the helper's data is data-first.
 *
 * A predicate of another shape (`isX(args[1])`, a call of another function) proves nothing here, and the signatures speak.
 */
export interface DualProof {
  readonly count: Option.Option<number>;
  readonly firstArgument: boolean;
  readonly functionAt: Option.Option<number>;
}

/**
 * What nothing is proven about.
 */
export const NO_PROOF: DualProof = {
  count: Option.none(),
  firstArgument: false,
  functionAt: Option.none(),
};

/**
 * The value of a literal node.
 */
const literalValue = (node: { readonly type: string }): Option.Option<unknown> => {
  return pipe(
    node,
    Option.liftPredicate(({ type }) => {
      return type === 'Literal';
    }),
    Option.filter(Predicate.hasProperty('value')),
    Option.map(({ value }) => {
      return value;
    }),
  );
};

/**
 * The number a literal is.
 */
const numberLiteral = (node: { readonly type: string }): Option.Option<number> => {
  return Option.flatMap(literalValue(node), Option.liftPredicate(Predicate.isNumber));
};

/**
 * The index of the argument an expression reads (`args[1]` → 1), when it reads one of the parameter.
 */
const argumentIndex = (expression: Argument, parameter: string): Option.Option<number> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('MemberExpression', ({ computed, object, property }) => {
      return Option.filter(numberLiteral(property), () => {
        return computed && Option.contains(identifierName(object), parameter);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a member reads `length` of the named parameter, given its object and property.
 */
const namesLengthOf = (object: Argument | PrivateIdentifier, property: Argument | PrivateIdentifier, parameter: string): boolean => {
  return isIdentifierNamed(object, parameter) && isIdentifierNamed(property, 'length');
};

/**
 * Whether an expression reads the length of the parameter: `args.length`.
 */
const isLengthOf = (expression: Argument | PrivateIdentifier, parameter: string): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('MemberExpression', ({ computed, object, property }) => {
      return !computed && namesLengthOf(object, property, parameter);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The fewest arguments a leaf of a predicate asks for: `args.length >= N` is N and `args.length > N` is N + 1.
 */
const countOf = (leaf: Argument, parameter: string): Option.Option<number> => {
  return Match.value(leaf).pipe(
    Match.discriminator('type')('BinaryExpression', ({ left, operator, right }) => {
      return pipe(
        numberLiteral(right),
        Option.filter(() => {
          return isLengthOf(left, parameter);
        }),
        Option.flatMap((bound) => {
          return Match.value(operator).pipe(
            Match.when('>=', () => {
              return Option.some(bound);
            }),
            Match.when('>', () => {
              return Option.some(bound + 1);
            }),
            Match.orElse(() => {
              return Option.none<number>();
            }),
          );
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether the operands compare `typeof` of a value strictly against the literal `"function"`.
 */
const isTypeofFunction = (unary: string, operator: string, right: Argument): boolean => {
  return Match.value({
    operator,
    unary,
  }).pipe(
    Match.when(
      {
        operator: '===',
        unary: 'typeof',
      },
      () => {
        return Option.contains(literalValue(right), 'function');
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The index of the argument a leaf of a predicate tells a function by: `typeof args[N] === "function"`.
 */
const functionIndexOf = (leaf: Argument, parameter: string): Option.Option<number> => {
  return Match.value(leaf).pipe(
    Match.discriminator('type')('BinaryExpression', ({ left, operator, right }) => {
      return Match.value(left).pipe(
        Match.discriminator('type')('UnaryExpression', ({ argument, operator: unary }) => {
          return Option.filter(argumentIndex(argument, parameter), () => {
            return isTypeofFunction(unary, operator, right);
          });
        }),
        Match.orElse(() => {
          return Option.none();
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a leaf of a predicate tests the first argument: `isX(args[0])`.
 */
const testsFirstArgument = (leaf: Argument, parameter: string): boolean => {
  return Match.value(leaf).pipe(
    Match.discriminator('type')('CallExpression', ({ arguments: callArguments }: CallExpression) => {
      return Option.exists(Array.head(callArguments), (argument) => {
        return Predicate.isTupleOf(callArguments, 1) && Option.contains(argumentIndex(argument, parameter), 0);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The alternatives of a predicate: the leaves joined with `||`, each of which makes a call data-first on its own. A `&&`
 * conjunction is a leaf of its own that proves nothing, since one of its operands alone does not make a call data-first
 * (`isStream(args[0]) && isStream(args[1])`).
 */
const leavesOf = (expression: Argument): readonly Argument[] => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('LogicalExpression', ({ left, operator, right }) => {
      return Match.value(operator).pipe(
        Match.when('||', () => {
          return [...leavesOf(left), ...leavesOf(right)];
        }),
        Match.orElse(() => {
          return [expression];
        }),
      );
    }),
    Match.orElse((leaf) => {
      return [leaf];
    }),
  );
};

/**
 * The expression a function returns: its body, or the argument of the return statement that starts its block.
 */
export const returnedExpression = (predicate: ArrowFunctionExpression | FunctionNode): Option.Option<Argument> => {
  return Match.value(predicate.body).pipe(
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return Option.flatMap(Array.head(body), (statement) => {
        return Match.value(statement).pipe(
          Match.discriminator('type')('ReturnStatement', ({ argument }) => {
            return Option.fromNullishOr(argument);
          }),
          Match.orElse(() => {
            return Option.none();
          }),
        );
      });
    }),
    Match.orElse((expression) => {
      return Option.fromNullishOr(expression);
    }),
  );
};

/**
 * What the alternatives of a predicate prove: the fewest arguments of any `args.length >= N`, the first `typeof args[N] ===
 * "function"` and whether `isX(args[0])` is one of them.
 */
const proofOfLeaves = (leaves: readonly Argument[], parameter: string): DualProof => {
  return {
    count: pipe(
      leaves,
      Array.flatMap((leaf) => {
        return Option.toArray(countOf(leaf, parameter));
      }),
      Array.head,
    ),
    firstArgument: Array.some(leaves, (leaf) => {
      return testsFirstArgument(leaf, parameter);
    }),
    functionAt: pipe(
      leaves,
      Array.flatMap((leaf) => {
        return Option.toArray(functionIndexOf(leaf, parameter));
      }),
      Array.head,
    ),
  };
};

/**
 * What the predicate of a `dual` proves about a data-first call.
 */
export const proofOfPredicate = (predicate: ArrowFunctionExpression | FunctionNode): DualProof => {
  const parameter = pipe(predicate.params, Array.head, Option.flatMap(identifierName), Option.getOrElse(Function.constant('')));

  return Option.match(returnedExpression(predicate), {
    onNone: Function.constant(NO_PROOF),
    onSome: (expression) => {
      return proofOfLeaves(leavesOf(expression), parameter);
    },
  });
};
