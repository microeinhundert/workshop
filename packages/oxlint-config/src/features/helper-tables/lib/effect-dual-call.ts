import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { Argument, CallExpression } from 'oxc-parser';

import { identifierName } from '../../../shared/lib/identifier-name.ts';
import type { Definition } from '../../../shared/lib/parsed-definitions.ts';
import type { Resolve, Scope } from '../../../shared/lib/parsed-module.ts';
import { chainOf, chainOfCallee } from './effect-alias-chain.ts';
import { type DualProof, leadingReturn, NO_PROOF, proofOfPredicate } from './effect-dual-predicate.ts';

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
    Match.orElse(Function.constFalse),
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
 * The `dual(…)` call a function returns, as `makeRunMain = (f) => dual(…)` does.
 */
const dualCallOfFactory = (definition: Definition): Option.Option<CallExpression> => {
  return Match.value(definition).pipe(
    Match.discriminator('type')('VariableDeclarator', ({ init }) => {
      return Match.value(init).pipe(
        Match.discriminator('type')('ArrowFunctionExpression', (factory) => {
          return Option.flatMap(leadingReturn(factory), dualCallOf);
        }),
        Match.orElse(() => {
          return Option.none<CallExpression>();
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The `dual(…)` call a call of a factory returns: the callee leads to a function that returns a `dual(…)` call.
 */
const dualCallOfFactoryCall = (scope: Scope, call: CallExpression, resolve: Resolve): Option.Option<CallExpression> => {
  return pipe(
    chainOfCallee(scope, call.callee, resolve),
    Array.findFirst(([, definition]) => {
      return dualCallOfFactory(definition);
    }),
  );
};

/**
 * The `dual(…)` call an initializer is, directly or through a call of a function that returns it.
 */
const dualCallOfInitializer = (scope: Scope, initializer: Argument, resolve: Resolve): Option.Option<CallExpression> => {
  return Match.value(initializer).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.orElse(dualCallOf(call), () => {
        return dualCallOfFactoryCall(scope, call, resolve);
      });
    }),
    Match.orElse(() => {
      return Option.none<CallExpression>();
    }),
  );
};

/**
 * The `dual(…)` call a definition is initialized with, directly or through a call of a function that returns it.
 */
const dualCallOfDefinition = (scope: Scope, definition: Definition, resolve: Resolve): Option.Option<CallExpression> => {
  return Match.value(definition).pipe(
    Match.discriminator('type')('VariableDeclarator', ({ init }) => {
      return Option.flatMap(Option.fromNullishOr(init), (initializer) => {
        return dualCallOfInitializer(scope, initializer, resolve);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * What the `dual(…)` call that defines a name proves, followed
 * through the aliases of the name, or nothing when it is no dual.
 */
export const proofOfName = (scope: Scope, name: string, resolve: Resolve): DualProof => {
  return pipe(
    chainOf(scope, name, resolve),
    Array.findFirst(([located, definition]) => {
      return dualCallOfDefinition(located, definition, resolve);
    }),
    Option.match({
      onNone: () => {
        return NO_PROOF;
      },
      onSome: proofOfDual,
    }),
  );
};
