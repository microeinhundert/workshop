import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The value a statement returns: `none` for any statement but a `return` of a value.
 */
const returnedByStatement = (statement: ESTree.Statement): Option.Option<ESTree.Expression> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.fromNullishOr(argument);
    }),
    Match.orElse(Option.none<ESTree.Expression>),
  );
};

/**
 * The value a block returns when its only statement is a `return` of a value.
 */
const returnedByBlock = (block: ESTree.BlockStatement): Option.Option<ESTree.Expression> => {
  return pipe(
    Array.head(block.body),
    Option.filter(() => {
      return Predicate.isTupleOf(block.body, 1);
    }),
    Option.flatMap(returnedByStatement),
  );
};

/**
 * Requires `Option.liftThrowable` (or `Result.try` to keep the error) to turn a throwing call into a value, instead of
 * a `try` whose block only returns a call and whose `catch` only returns a fallback.
 */
export const preferLiftThrowable = defineRule({
  create: (context) => {
    return {
      TryStatement: (node) => {
        const returnsCall = Option.exists(returnedByBlock(node.block), (value) => {
          return unwrapSyntax(value).type === 'CallExpression';
        });

        const returnsFallback = Option.exists(Option.fromNullishOr(node.handler), (handler) => {
          return Option.isSome(returnedByBlock(handler.body));
        });

        if (!returnsCall || !returnsFallback || Predicate.isNotNull(node.finalizer)) {
          return;
        }

        context.report({
          messageId: 'liftThrowable',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Option.liftThrowable` or `Result.try({ try, catch })` to turn a throwing call into a value, not a `try` that returns a fallback.',
    },
    messages: {
      liftThrowable:
        'Turn a throwing call into a value with `Option.liftThrowable(f)(…)` and give the fallback with `Option.getOrElse` (or `Option.getOrNull`, `Option.getOrUndefined`), or with `Result.try({ try: () => …, catch: (error) => … })` when the error matters, not a `try` whose `catch` returns a fallback.',
    },
    type: 'suggestion',
  },
});
