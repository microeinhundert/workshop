import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { returnedExpression } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that lifts a value that may be `null` or `undefined` into an `Option`.
 */
const FROM_NULLISH = ['Option.fromNullishOr'];

/**
 * The expression a `function` expression returns when its body is a single `return` statement.
 */
const functionResult = (callback: ESTree.Function): Option.Option<ESTree.Expression> => {
  return pipe(
    Option.fromNullishOr(callback.body),
    Option.flatMap(({ body }) => {
      return Option.liftPredicate(body, (statements) => {
        return statements.length === 1;
      });
    }),
    Option.flatMap(Array.head),
    Option.flatMap((statement) => {
      return Match.value(statement).pipe(
        Match.discriminator('type')('ReturnStatement', ({ argument }) => {
          return Option.fromNullishOr(argument);
        }),
        Match.orElse(Option.none<ESTree.Expression>),
      );
    }),
  );
};

/**
 * The one expression a callback returns: an arrow function's, or a `function` expression's whose body is a single
 * `return`; none for anything else.
 */
const callbackResult = (callback: ESTree.Node): Option.Option<ESTree.Expression> => {
  return Match.value(callback).pipe(Match.discriminator('type')('ArrowFunctionExpression', returnedExpression), Match.discriminator('type')('FunctionExpression', functionResult), Match.orElse(Option.none<ESTree.Expression>));
};

/**
 * Whether a callback does nothing but return `Option.fromNullishOr(value)`.
 */
const returnsFromNullish = (references: References, callback: ESTree.Node): boolean => {
  return Option.exists(callbackResult(callback), (returned) => {
    const call = unwrapSyntax(returned);

    return call.type === 'CallExpression' && isReferenceTo(references, call.callee, FROM_NULLISH);
  });
};

/**
 * The message an `Option.flatMap` argument earns: `bareFromNullish` when it is `Option.fromNullishOr` itself,
 * `flatMapNullish` when it is a callback that only returns a call of it, none otherwise.
 */
const liftedNullish = (references: References, argument: ESTree.Node): Option.Option<'bareFromNullish' | 'flatMapNullish'> => {
  const step = unwrapSyntax(argument);

  if (isReferenceTo(references, step, FROM_NULLISH)) {
    return Option.some('bareFromNullish');
  }

  if (returnsFromNullish(references, step)) {
    return Option.some('flatMapNullish');
  }

  return Option.none();
};

/**
 * Requires `Option.flatMapNullishOr` where `Option.flatMap` is given only `Option.fromNullishOr`, or a callback (an arrow
 * or a `function` expression) that does nothing but return `Option.fromNullishOr(value)`: `flatMapNullishOr` is the
 * documented combination of `flatMap` with `fromNullishOr`, for a function that may return `null` or `undefined`.
 * `Option.andThen` is not checked.
 */
export const preferFlatMapNullish = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Option.flatMap'])) {
          return;
        }

        const found = Array.findFirst(node.arguments, (argument) => {
          return liftedNullish(references, argument);
        });

        if (Option.isNone(found)) {
          return;
        }

        context.report({
          messageId: found.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Option.flatMapNullishOr` where `Option.flatMap` only wraps its result in `Option.fromNullishOr`.',
    },
    messages: {
      bareFromNullish: 'Write `Option.flatMapNullishOr(Function.identity)` (or `Option.flatMapNullishOr(option, Function.identity)`) instead of `Option.flatMap` given `Option.fromNullishOr`: it turns a `Some` of `null` or `undefined` into `None`.',
      flatMapNullish: 'Write `Option.flatMapNullishOr(option, (value) => nullableResult)` instead of `Option.flatMap` whose callback only returns `Option.fromNullishOr`.',
    },
    type: 'suggestion',
  },
});
