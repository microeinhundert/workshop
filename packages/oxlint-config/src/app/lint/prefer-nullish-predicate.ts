import { Array, Option, pipe, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The guard of `Predicate` that does what a test of an `Option` made of a value does, by the test and the constructor
 * (`Option.isSome` of `Option.fromNullishOr` is `Predicate.isNotNullish`).
 */
const GUARDS = {
  'Option.isNone Option.fromNullishOr': 'Predicate.isNullish',
  'Option.isNone Option.fromNullOr': 'Predicate.isNull',
  'Option.isNone Option.fromUndefinedOr': 'Predicate.isUndefined',
  'Option.isSome Option.fromNullishOr': 'Predicate.isNotNullish',
  'Option.isSome Option.fromNullOr': 'Predicate.isNotNull',
  'Option.isSome Option.fromUndefinedOr': 'Predicate.isNotUndefined',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The path of the function a call calls, when it is a call of one argument.
 */
const calleeOfUnary = (references: References, node: ESTree.Node): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(unwrapParentheses(node), isNodeOfType('CallExpression')),
    Option.filter(({ arguments: args }) => {
      return args.length === 1;
    }),
    Option.flatMap(({ callee }) => {
      return referencePath(references, callee);
    }),
  );
};

/**
 * The guard a call of `Option.isSome` or `Option.isNone` on an `Option` made of a value is replaced by, when it is such
 * a call.
 */
const guardOf = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    calleeOfUnary(references, call),
    Option.flatMap((test) => {
      return pipe(
        Array.head(call.arguments),
        Option.flatMap((argument) => {
          return calleeOfUnary(references, argument);
        }),
        Option.flatMap((constructor) => {
          return Record.get<string, string>(GUARDS, `${test} ${constructor}`);
        }),
      );
    }),
  );
};

/**
 * Requires the guards of `effect/Predicate` where the presence of a value is tested through an `Option` made of it:
 * `Predicate.isNotNullish(x)` and `Predicate.isNullish(x)`, not `Option.isSome(Option.fromNullishOr(x))` and
 * `Option.isNone(Option.fromNullishOr(x))` (`isNotNull`, `isNull`, `isNotUndefined` and `isUndefined` for
 * `Option.fromNullOr` and `Option.fromUndefinedOr`), which build an `Option` only to read it.
 */
export const preferNullishPredicate = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const guard = guardOf(references, node);

        if (Option.isSome(guard)) {
          context.report({
            data: {
              guard: guard.value,
            },
            messageId: 'preferGuard',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the guards of effect/Predicate over Option.isSome or Option.isNone of Option.fromNullishOr, fromNullOr or fromUndefinedOr.',
    },
    messages: {
      preferGuard: 'Use `{{guard}}(value)` instead of testing an `Option` made of the value.',
    },
    type: 'suggestion',
  },
});
