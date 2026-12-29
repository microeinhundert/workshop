import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { takesOneParameter } from '../../shared/lib/sole-parameters.ts';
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
 * The one expression a callback returns: an arrow function's, or a `function`
 * expression's whose body is a single `return`; none for anything else.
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
 * Whether an expression is a call of `Option.fromNullishOr`.
 */
const isFromNullishCall = (references: References, expression: ESTree.Node): boolean => {
  const call = unwrapSyntax(expression);

  return call.type === 'CallExpression' && isReferenceTo(references, call.callee, FROM_NULLISH);
};

/**
 * Whether a callback takes the element alone: one parameter that is no rest parameter. `Array.flatMapNullishOr` calls
 * its function with the element only, so a callback that reads the index `Array.flatMap` passes cannot move there.
 */
const readsElementOnly = (callback: ESTree.Node): boolean => {
  if (callback.type !== 'ArrowFunctionExpression' && callback.type !== 'FunctionExpression') {
    return false;
  }

  return (
    takesOneParameter(callback) &&
    !Array.some(callback.params, (parameter) => {
      return parameter.type === 'RestElement';
    })
  );
};

/**
 * Whether a callback does nothing but return `Option.toArray(Option.fromNullishOr(value))`,
 * the one or no element `Array.flatMapNullishOr` keeps.
 */
const returnsNullishArray = (references: References, callback: ESTree.Node): boolean => {
  const step = unwrapSyntax(callback);

  if (!readsElementOnly(step)) {
    return false;
  }

  return Option.exists(callbackResult(step), (returned) => {
    const call = unwrapSyntax(returned);

    if (call.type !== 'CallExpression' || !isReferenceTo(references, call.callee, ['Option.toArray'])) {
      return false;
    }

    return Array.some(call.arguments, (argument) => {
      return isFromNullishCall(references, argument);
    });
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
 * A message of the rule.
 */
type MessageId = 'arrayFlatMapNullish' | 'bareFromNullish' | 'flatMapNullish';

/**
 * The message an `Array.flatMap` call earns: `arrayFlatMapNullish` when a callback of it only returns
 * `Option.toArray(Option.fromNullishOr(value))`, none otherwise.
 */
const arrayFlatMapMessage = (references: References, node: ESTree.CallExpression): Option.Option<MessageId> => {
  const wraps = Array.some(node.arguments, (argument) => {
    return returnsNullishArray(references, argument);
  });

  if (!wraps) {
    return Option.none();
  }

  return Option.some('arrayFlatMapNullish');
};

/**
 * The message a call earns: an `Array.flatMap` call's ({@link arrayFlatMapMessage}), an `Option.flatMap` call's
 * ({@link liftedNullish} of its first argument that earns one), none for any other call.
 */
const messageOf = (references: References, node: ESTree.CallExpression): Option.Option<MessageId> => {
  if (isReferenceTo(references, node.callee, ['Array.flatMap'])) {
    return arrayFlatMapMessage(references, node);
  }

  if (!isReferenceTo(references, node.callee, ['Option.flatMap'])) {
    return Option.none();
  }

  return Array.findFirst(node.arguments, (argument) => {
    return liftedNullish(references, argument);
  });
};

/**
 * Requires `Option.flatMapNullishOr` where `Option.flatMap` is given only `Option.fromNullishOr`, or a callback (an
 * arrow or a `function` expression) that does nothing but return `Option.fromNullishOr(value)`: `flatMapNullishOr` is
 * the documented combination of `flatMap` with `fromNullishOr`, for a function that may return `null` or `undefined`.
 * Likewise `Array.flatMapNullishOr` where `Array.flatMap` is given a callback of the element alone (one parameter, no
 * rest parameter, since `flatMapNullishOr` passes no index) that only returns
 * `Option.toArray(Option.fromNullishOr(value))`; `Option.fromUndefinedOr` is left alone, since it keeps a `null` that
 * `flatMapNullishOr` drops. `Option.andThen` is not checked.
 */
export const preferFlatMapNullish = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const found = messageOf(references, node);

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
      description: 'Require `Option.flatMapNullishOr` (or `Array.flatMapNullishOr`) where `Option.flatMap` (or `Array.flatMap`) only wraps its result in `Option.fromNullishOr`.',
    },
    messages: {
      arrayFlatMapNullish: 'Write `Array.flatMapNullishOr(array, (element) => nullableResult)` instead of `Array.flatMap` whose callback only returns `Option.toArray(Option.fromNullishOr(…))`: it maps and drops the `null` and `undefined` results in one step.',
      bareFromNullish: 'Write `Option.flatMapNullishOr(Function.identity)` (or `Option.flatMapNullishOr(option, Function.identity)`) instead of `Option.flatMap` given `Option.fromNullishOr`: it turns a `Some` of `null` or `undefined` into `None`.',
      flatMapNullish: 'Write `Option.flatMapNullishOr(option, (value) => nullableResult)` instead of `Option.flatMap` whose callback only returns `Option.fromNullishOr`.',
    },
    type: 'suggestion',
  },
});
