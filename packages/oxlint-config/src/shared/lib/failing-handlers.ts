import { Array, HashSet, Match, Option, pipe, type Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { type ImportedName, isImportedNamed } from './imported-names.ts';
import { localDefinition, localFunction } from './local-function.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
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
 * The effects that cannot fail with a typed error, as a call or as a value: a handler that returns one never fails.
 * `Effect.die` is not one: it leaves no typed error, but its defect still reaches a caller that discards an `Effect.exit`,
 * so a helper that dies is followed.
 */
const NON_FAILING_EFFECTS = ['Effect.log', 'Effect.logDebug', 'Effect.logError', 'Effect.logFatal', 'Effect.logInfo', 'Effect.logTrace', 'Effect.logWarning', 'Effect.succeed', 'Effect.succeedNone', 'Effect.succeedSome', 'Effect.sync', 'Effect.void'];

/**
 * The steps after which a pipe still cannot fail when its value cannot: they map the success value.
 */
const NON_FAILING_STEPS = ['Effect.as', 'Effect.asVoid', 'Effect.map'];

/**
 * The branches an expression chooses between: both sides of a conditional or a logical expression, split as far as they
 * go, else the expression itself.
 */
const branchesOf = (node: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return Array.flatMap([consequent, alternate], branchesOf);
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return Array.flatMap([left, right], branchesOf);
    }),
    Match.orElse((expression): readonly ESTree.Node[] => {
      return [expression];
    }),
  );
};

/**
 * Whether a step of a pipe maps the success value only, as a reference or as a call (`Effect.asVoid`, `Effect.map(f)`).
 */
const isNonFailingStep = (references: References, step: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(step)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(references, callee, NON_FAILING_STEPS);
    }),
    Match.orElse((reference) => {
      return isReferenceTo(references, reference, NON_FAILING_STEPS);
    }),
  );
};

/**
 * Whether an expression is an effect known not to fail with a typed error: a constructor of {@link NON_FAILING_EFFECTS}, or
 * a pipe that starts from one and only maps its value.
 */
const isNonFailingEffect = (references: References, node: ESTree.Node): boolean => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'CallExpression') {
    return isReferenceTo(references, expression, NON_FAILING_EFFECTS);
  }

  if (isReferenceTo(references, expression.callee, NON_FAILING_EFFECTS)) {
    return true;
  }

  return Option.exists(pipeCall(references, expression), ({ steps, value }) => {
    if (!isNonFailingEffect(references, value)) {
      return false;
    }

    return Array.every(steps, (step) => {
      return isNonFailingStep(references, step);
    });
  });
};

/**
 * Whether a node is a function that is neither a generator nor async, which a handler must be to be read by its returns.
 */
const isPlainFunction = (
  node: ESTree.Node,
): node is Extract<
  ESTree.Node,
  {
    readonly generator: boolean;
  }
> => {
  if (!isRuntimeFunction(node)) {
    return false;
  }

  return !node.generator && !node.async;
};

/**
 * Whether a plain function has returns and every branch of them satisfies a check; one without a return (or a generator)
 * satisfies none.
 */
const everyBranchReturned = (references: References, fn: ESTree.Node, check: Predicate.Predicate<ESTree.Node>): boolean => {
  if (!isPlainFunction(fn)) {
    return false;
  }

  const branches = Array.flatMap(returnedExpressions(references.sourceCode, fn), branchesOf);

  return !Array.isReadonlyArrayEmpty(branches) && Array.every(branches, check);
};

/**
 * The definition a name holds when it is a module-local binding not read yet.
 */
const definitionNotRead = (references: References, node: ESTree.Node, reading: HashSet.HashSet<number>): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return localDefinition(references, identifier);
    }),
    Option.filter((definition) => {
      return !HashSet.has(reading, definition.start);
    }),
  );
};

/**
 * Whether a function literal returns only non-failing effects, or a reference is one of them (`Effect.succeed` as a handler).
 */
const isNonFailingHandler = (references: References, node: ESTree.Node): boolean => {
  if (!isRuntimeFunction(node)) {
    return true;
  }

  return everyBranchReturned(references, node, (branch) => {
    return isNonFailingEffect(references, branch);
  });
};

/**
 * Whether a handler is proven never to fail (see {@link handlerMayFail}); `reading` holds the start offsets of the
 * definitions being read, so that a handler that names itself ends.
 */
const neverFailsReading = (references: HandlerReferences, handler: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  const node = unwrapSyntax(handler);

  if (isRuntimeFunction(node) || isReferenceTo(references, node, NON_FAILING_EFFECTS)) {
    return isNonFailingHandler(references, node);
  }

  const named = definitionNotRead(references, node, reading);

  if (Option.isSome(named)) {
    return neverFailsReading(references, named.value, HashSet.add(reading, named.value.start));
  }

  if (node.type !== 'CallExpression') {
    return false;
  }

  return Option.exists(localFunction(references, node.callee), (factory) => {
    const next = HashSet.add(reading, factory.start);

    return (
      !HashSet.has(reading, factory.start) &&
      everyBranchReturned(references, factory, (branch) => {
        return neverFailsReading(references, branch, next);
      })
    );
  });
};

/**
 * Whether a handler may fail: true unless it is proven not to, so that a handler the rule cannot read counts as one that
 * fails. Proven are a function literal (not a generator, not async) whose every returned expression, conditional and
 * logical branches split, is a non-failing effect (`Effect.succeed`, `succeedNone`, `succeedSome`, `sync`, `void`, the
 * `log` family, or a pipe from one that only maps the value; not `Effect.die`, whose defect a discarded exit drops); a name of the module that holds such a
 * function or names one that does; and a call of a function of the module whose every return is such a handler. A member
 * expression, a call of anything else, an imported name and an `Effect.gen`, `Effect.fn` or `Effect.fnUntraced` handler
 * may fail.
 */
export const handlerMayFail = (references: HandlerReferences, handler: ESTree.Node): boolean => {
  return !neverFailsReading(references, handler, HashSet.empty());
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
