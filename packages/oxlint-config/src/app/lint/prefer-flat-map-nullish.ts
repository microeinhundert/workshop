import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { returnedExpression } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether an `Option.flatMap` argument only lifts a nullish value into an `Option`: `Option.fromNullishOr` itself, or an
 * arrow function that returns a call of it.
 */
const liftsNullish = (references: References, argument: ESTree.Node): boolean => {
  const step = unwrapSyntax(argument);

  if (isReferenceTo(references, step, ['Option.fromNullishOr'])) {
    return true;
  }

  return (
    step.type === 'ArrowFunctionExpression' &&
    Option.exists(returnedExpression(step), (returned) => {
      const call = unwrapSyntax(returned);

      return call.type === 'CallExpression' && isReferenceTo(references, call.callee, ['Option.fromNullishOr']);
    })
  );
};

/**
 * Requires `Option.flatMapNullishOr` where `Option.flatMap` is given only `Option.fromNullishOr`, or a callback that
 * does nothing but return `Option.fromNullishOr(value)`: `flatMapNullishOr` maps to a value that may be `null` or
 * `undefined` and yields `None` for it, without building the intermediate `Option`.
 */
export const preferFlatMapNullish = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Option.flatMap'])) {
          return;
        }

        const lifts = pipe(
          node.arguments,
          Array.some((argument) => {
            return liftsNullish(references, argument);
          }),
        );

        if (!lifts) {
          return;
        }

        context.report({
          messageId: 'flatMapNullish',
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
      flatMapNullish: 'Write `Option.flatMapNullishOr(option, (value) => nullableResult)` (or `Option.flatMapNullishOr(read)`) instead of `Option.flatMap` whose callback only returns `Option.fromNullishOr`.',
    },
    type: 'suggestion',
  },
});
