import { Array, Match, Option, pipe, Predicate } from 'effect';
import type { Argument, CallExpression } from 'oxc-parser';

import { chainOf } from './effect-alias-chain.ts';
import { type DualProof, NO_PROOF, proofOfPredicate } from './effect-dual-predicate.ts';
import { type Definition, identifierName, type Resolve, type Scope } from './effect-source-scope.ts';

/**
 * What the first argument of a `dual(…)` call proves: the arity it names, or what its predicate says.
 */
const proofOfDual = (call: CallExpression): DualProof => {
  return Option.match(Array.head(call.arguments), {
    onNone: () => {
      return NO_PROOF;
    },
    onSome: (first) => {
      return Match.value(first).pipe(
        Match.discriminator('type')('Literal', ({ value }) => {
          return {
            ...NO_PROOF,
            count: Option.liftPredicate(value, Predicate.isNumber),
          };
        }),
        Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', proofOfPredicate),
        Match.orElse(() => {
          return NO_PROOF;
        }),
      );
    },
  });
};

/**
 * Whether a callee is `dual` or a member named `dual` (`Function.dual`).
 */
const isDual = (callee: CallExpression['callee']): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'dual';
    }),
    Match.discriminator('type')('MemberExpression', ({ property }) => {
      return Option.contains(identifierName(property), 'dual');
    }),
    Match.orElse(() => {
      return false;
    }),
  );
};

/**
 * The `dual(…)` call an initializer is.
 */
const dualCallOf = (initializer: Argument): Option.Option<CallExpression> => {
  return Match.value(initializer).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.liftPredicate(call, ({ callee }) => {
        return isDual(callee);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The `dual(…)` call a definition is initialized with.
 */
const dualCallOfDefinition = (definition: Definition): Option.Option<CallExpression> => {
  return Match.value(definition).pipe(
    Match.discriminator('type')('VariableDeclarator', ({ init }) => {
      return Option.flatMap(Option.fromNullishOr(init), dualCallOf);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * What the `dual(…)` call that defines a name proves, followed through the aliases of the name, or nothing when it is no
 * dual.
 */
export const proofOfName = (scope: Scope, name: string, resolve: Resolve): DualProof => {
  return pipe(
    chainOf(scope, name, resolve),
    Array.findFirst(([, definition]) => {
      return Option.isSome(dualCallOfDefinition(definition));
    }),
    Option.flatMap(([, definition]) => {
      return dualCallOfDefinition(definition);
    }),
    Option.match({
      onNone: () => {
        return NO_PROOF;
      },
      onSome: proofOfDual,
    }),
  );
};
