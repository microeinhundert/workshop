import { Array, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, type References } from './references.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The constructors of an effect that fails: a handler that returns one maps the failure instead of recovering it.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failSync'];

/**
 * The steps that run their argument after the effect they are applied to, so the result is a failure when the argument
 * is one: `Effect.andThen(failure)`, `Effect.flatMap(() => failure)`.
 */
const SEQUENCING_STEPS = ['Effect.andThen', 'Effect.flatMap'];

/**
 * The expressions a statement returns, through its blocks and `if` branches; a nested function's returns are its own.
 */
const statementReturns = (statement: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.toArray(Option.fromNullishOr(argument));
    }),
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return Array.flatMap(body, statementReturns);
    }),
    Match.discriminator('type')('IfStatement', ({ alternate, consequent }) => {
      return [
        ...statementReturns(consequent),
        ...Option.match(Option.fromNullishOr(alternate), {
          onNone: Array.empty,
          onSome: statementReturns,
        }),
      ];
    }),
    Match.orElse(Array.empty<ESTree.Node>),
  );
};

/**
 * Every expression a handler function returns: its expression body, or the argument of each `return` of its block.
 */
const returnedExpressions = (handler: ESTree.Node): readonly ESTree.Node[] => {
  if (handler.type !== 'ArrowFunctionExpression' && handler.type !== 'FunctionExpression') {
    return [];
  }

  return Option.match(Option.fromNullishOr(handler.body), {
    onNone: Array.empty,
    onSome: (body) => {
      if (body.type !== 'BlockStatement') {
        return [body];
      }

      return statementReturns(body);
    },
  });
};

/**
 * Whether an expression is an effect that fails: a failing constructor (`Effect.fail(…)`), a pipe whose last step
 * sequences one (`….pipe(Effect.andThen(Effect.fail(error)))`), or `Effect.andThen(effect, failure)`; a function
 * argument of a sequencing step fails when every path of it returns one.
 */
const isFailure = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, call.callee, FAILING_CONSTRUCTORS)) {
    return true;
  }

  /**
   * Whether the step a sequencing call runs next fails: a failure, or a function whose every return is one.
   */
  const nextFails = (next: ESTree.Node): boolean => {
    if (isFailure(references, next)) {
      return true;
    }

    const returned = returnedExpressions(next);

    if (Array.isReadonlyArrayEmpty(returned)) {
      return false;
    }

    return Array.every(returned, (expression) => {
      return isFailure(references, expression);
    });
  };

  if (isReferenceTo(references, call.callee, SEQUENCING_STEPS)) {
    return Option.exists(Array.last(call.arguments), nextFails);
  }

  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return Option.exists(Array.last(steps), (step) => {
      return isFailure(references, step);
    });
  });
};

/**
 * Whether a handler fails on every path it returns from (`Effect.fail(…)`, or a step that ends in one), so it maps the
 * error, or fails again after some work, rather than recovering from it.
 */
export const handlerFails = (references: References, handler: ESTree.Node): boolean => {
  const returned = returnedExpressions(handler);

  if (Array.isReadonlyArrayEmpty(returned)) {
    return false;
  }

  return Array.every(returned, (expression) => {
    return isFailure(references, expression);
  });
};

/**
 * The swallowing handlers that take a handler of the error as their last argument, which may fail again instead.
 */
const REFAILABLE_HANDLERS = ['Effect.catch', 'Effect.orElse'];

/**
 * Whether a call is an `Effect.catch` or `Effect.orElse` whose handler fails on every path, so it recovers nothing
 * (#1171).
 */
export const refailsInHandler = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, REFAILABLE_HANDLERS)) {
    return false;
  }

  return Option.exists(Array.last(call.arguments), (handler) => {
    return handlerFails(references, handler);
  });
};
