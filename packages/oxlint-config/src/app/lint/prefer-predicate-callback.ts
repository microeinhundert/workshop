import { Array, Function, Match, Option, pipe, type Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { guardCallOn, returnedExpression, soleParameter } from '../../shared/lib/predicate-lambdas.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';

/**
 * Whether an argument is the global `Boolean`, which no binding of the module declares.
 */
const isGlobalBoolean = (argument: ESTree.Argument, isDeclared: Predicate.Predicate<ESTree.IdentifierReference>): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifier.name === 'Boolean' && !isDeclared(identifier);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The check that an identifier is declared by a binding of the module.
 */
const isDeclared = (context: Context): Predicate.Predicate<ESTree.IdentifierReference> => {
  return (identifier) => {
    return Option.exists(resolveVariable(context.sourceCode, identifier), ({ defs }) => {
      return Array.isReadonlyArrayNonEmpty(defs);
    });
  };
};

/**
 * The guard a lambda only passes its parameter to, as written.
 */
const wrappedGuard = (context: Context, node: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return pipe(
    soleParameter(node),
    Option.flatMap((parameter) => {
      return Option.flatMap(returnedExpression(node), (expression) => {
        return guardCallOn(context, expression, parameter);
      });
    }),
    Option.filter(({ field }) => {
      return Option.isNone(field);
    }),
    Option.map(({ callee }) => {
      return callee;
    }),
  );
};

/**
 * Requires `Predicate.isTruthy` for `Boolean` passed as a callback, and the guard itself for a lambda that only passes its
 * parameter on to one (`(value) => isFoo(value)`).
 */
export const preferPredicateCallback = defineRule({
  create: (context) => {
    return {
      ArrowFunctionExpression: (node) => {
        Option.match(wrappedGuard(context, node), {
          onNone: Function.constVoid,
          onSome: (callee) => {
            context.report({
              data: {
                callee,
              },
              messageId: 'wrappedGuard',
              node,
            });
          },
        });
      },
      CallExpression: (node) => {
        const declared = isDeclared(context);

        Array.forEach(node.arguments, (argument) => {
          if (isGlobalBoolean(argument, declared)) {
            context.report({
              messageId: 'booleanCallback',
              node: argument,
            });
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Predicate.isTruthy instead of Boolean as a callback, and a guard passed directly instead of wrapped in a lambda.',
    },
    messages: {
      booleanCallback: 'Pass `Predicate.isTruthy` from `effect` instead of `Boolean`.',
      wrappedGuard: 'This lambda only passes its parameter to `{{callee}}`. Pass `{{callee}}` itself.',
    },
    type: 'suggestion',
  },
});
