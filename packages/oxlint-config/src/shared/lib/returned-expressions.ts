import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { isRuntimeFunction } from './node-types.ts';

/**
 * What a walk through a function body reads: the visitor keys, which a `SourceCode` holds.
 */
interface Walk {
  readonly visitorKeys: VisitorKeys;
}

/**
 * The expressions a statement or expression returns from the function around it, leaving the functions nested in it
 * out.
 */
const returnedFrom = (walk: Walk, node: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }): readonly ESTree.Node[] => {
      return Option.toArray(Option.fromNullishOr(argument));
    }),
    Match.when(isRuntimeFunction, Array.empty<ESTree.Node>),
    Match.orElse((other) => {
      return Array.flatMap(childNodes(other, walk.visitorKeys), (child) => {
        return returnedFrom(walk, child);
      });
    }),
  );
};

/**
 * The expressions a function body returns: the arguments of the `return` statements of a block, or an expression body.
 */
const returnedFromBody = (walk: Walk, body: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return returnedFrom(walk, block);
    }),
    Match.orElse((node): readonly ESTree.Node[] => {
      return Array.of(node);
    }),
  );
};

/**
 * The expressions a function returns, leaving the functions nested in it out; none for a node that is not a function.
 */
export const returnedExpressions = (walk: Walk, fn: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    Option.liftPredicate(fn, isRuntimeFunction),
    Option.flatMapNullishOr(({ body }) => {
      return body;
    }),
    Option.map((body) => {
      return returnedFromBody(walk, body);
    }),
    Option.getOrElse(Array.empty<ESTree.Node>),
  );
};

/**
 * The argument of the one `return` of a block.
 */
const soleReturn = (statements: readonly ESTree.Statement[]): Option.Option<ESTree.Expression> => {
  return pipe(
    Option.liftPredicate(statements, (list) => {
      return Predicate.isTupleOf(list, 1);
    }),
    Option.flatMap(Array.head),
    Option.flatMap((statement) => {
      return Match.value(statement).pipe(
        Match.discriminator('type')('ReturnStatement', ({ argument }) => {
          return Option.fromNullishOr(argument);
        }),
        Match.orElse(Function.constant(Option.none())),
      );
    }),
  );
};

/**
 * The expression an arrow function or function expression returns when it does nothing else: its expression body, or
 * the argument of the `return` that is the only statement of its block.
 */
export const returnedExpression = (arrow: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<ESTree.Expression> => {
  return Option.flatMap(Option.fromNullishOr(arrow.body), (lambdaBody) => {
    return Match.value(lambdaBody).pipe(
      Match.discriminator('type')('BlockStatement', ({ body }) => {
        return soleReturn(body);
      }),
      Match.orElse((expression) => {
        return Option.some(expression);
      }),
    );
  });
};
