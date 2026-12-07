import { Array, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { type ImportedName, isImportedNamed } from './imported-names.ts';
import { localFunction } from './local-function.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The references of a rule that takes the handler factories imported from other modules, whose call returns a
 * handler that fails (a rule reads one file, so it cannot see into the module). Optional, so that the references of
 * another rule need not carry it: a rule that has the option spreads it into its references.
 */
export interface HandlerReferences extends References {
  readonly failingHandlerFactories?: readonly ImportedName[];
}

/**
 * The constructors of an effect that fails: a handler that returns one maps the failure instead of recovering it.
 */
const FAILING_CONSTRUCTORS = ['Effect.die', 'Effect.fail', 'Effect.failCause', 'Effect.failCauseSync', 'Effect.failSync'];

/**
 * The steps that run their argument after the effect they are applied to, so the result is a failure when the argument
 * is one: `Effect.andThen(failure)`, `Effect.flatMap(() => failure)`.
 */
const SEQUENCING_STEPS = ['Effect.andThen', 'Effect.flatMap'];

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

    const returned = returnedExpressions(references.sourceCode, next);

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
 * Whether a handler is a function that fails on every path it returns from.
 */
const failsDirectly = (references: References, handler: ESTree.Node): boolean => {
  const returned = returnedExpressions(references.sourceCode, handler);

  if (Array.isReadonlyArrayEmpty(returned)) {
    return false;
  }

  return Array.every(returned, (expression) => {
    return isFailure(references, expression);
  });
};

/**
 * Whether a handler fails: a function that does on every path, or a call of a function of the same module whose every
 * return is a handler that fails, the factory of a handler (`failedWith('Could not read')` for
 * `const failedWith = (step) => (cause) => Effect.fail(…)`). A function imported from another module is not read,
 * unless the option names it.
 * `reading` holds the start offsets of the factories being read (an offset, not the node: an Effect set compares by
 * structure, and a node hashed by structure walks the whole tree through its `parent` links), so that a factory that
 * calls itself ends.
 */
const readingHandlerFails = (references: HandlerReferences, handler: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  if (failsDirectly(references, handler)) {
    return true;
  }

  const call = unwrapSyntax(handler);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isImportedNamed(references, call.callee, references.failingHandlerFactories)) {
    return true;
  }

  return Option.exists(localFunction(references, call.callee), (factory) => {
    if (HashSet.has(reading, factory.start)) {
      return false;
    }

    const returned = returnedExpressions(references.sourceCode, factory);

    if (Array.isReadonlyArrayEmpty(returned)) {
      return false;
    }

    return Array.every(returned, (expression) => {
      return readingHandlerFails(references, expression, HashSet.add(reading, factory.start));
    });
  });
};

/**
 * Whether a handler fails on every path it returns from (`Effect.fail(…)`, or a step that ends in one), so it maps the
 * error, or fails again after some work, rather than recovering from it. A call of a function declared in the same
 * module whose returned function fails counts too (#1488); imports are not followed, since a rule reads one file, except the
 * factories its option names (`failingHandlerFactories`).
 */
export const handlerFails = (references: HandlerReferences, handler: ESTree.Node): boolean => {
  return readingHandlerFails(references, handler, HashSet.empty());
};

/**
 * Whether a handler fails on some path it returns from, or on every one: what a handler that recovers the whole failure
 * never does (`() => Effect.succeed(value)` never does, `(error) => isMissing(error) ? Effect.succeed('') : Effect.fail(error)`
 * does on one path).
 */
export const handlerMayFail = (references: HandlerReferences, handler: ESTree.Node): boolean => {
  if (handlerFails(references, handler)) {
    return true;
  }

  return Array.some(returnedExpressions(references.sourceCode, handler), (expression) => {
    return isFailure(references, expression);
  });
};

/**
 * The swallowing handlers that take a handler of the error as their last argument, which may fail again instead
 * (Effect 4 has no `Effect.orElse`; `catch` took its place).
 */
const REFAILABLE_HANDLERS = ['Effect.catch'];

/**
 * Whether a call is an `Effect.catch` whose handler fails on every path, so it recovers nothing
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
