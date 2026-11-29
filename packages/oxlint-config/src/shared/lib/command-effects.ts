import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isCombinatorStep, isCommand, type MakeScope } from './child-process-options.ts';
import { isCall, pipeline } from './pipelines.ts';
import { referencePath } from './references.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The `Effect` functions that take a value and not an effect to run (`Effect.succeed(command)` holds the command, it does
 * not evaluate it). A command given to any other `Effect` function is an effect it runs, or passes to one that does:
 * `map`, `as`, `asVoid`, `timeout`, `zip`, `all`, `exit`, `result`.
 */
const EFFECT_VALUE_FUNCTIONS = ['Effect.die', 'Effect.fail', 'Effect.failSync', 'Effect.succeed', 'Effect.sync'];

/**
 * The prefix of the `Effect` loggers, which print what they are given and do not run it.
 */
const LOGGER_PREFIX = 'Effect.log';

/**
 * The `Effect` functions that run the effect their callback returns, so a command a callback returns is spawned:
 * `Effect.flatMap(effect, () => command)`. The callback of `map` returns a value, so it is not here.
 */
const EFFECT_CALLBACK_RUNNERS = [
  'Effect.andThen',
  'Effect.catch',
  'Effect.catchCause',
  'Effect.catchDefect',
  'Effect.catchIf',
  'Effect.catchTag',
  'Effect.ensuring',
  'Effect.filterOrElse',
  'Effect.flatMap',
  'Effect.flatMapEager',
  'Effect.forEach',
  'Effect.matchCauseEffect',
  'Effect.matchEffect',
  'Effect.onError',
  'Effect.onExit',
  'Effect.orElse',
  'Effect.retryOrElse',
  'Effect.suspend',
  'Effect.tap',
  'Effect.tapCause',
  'Effect.tapDefect',
  'Effect.tapError',
  'Effect.timeoutOrElse',
];

/**
 * Whether a path is an `Effect` function that takes a value and not an effect to run: the value functions and the loggers.
 */
const isValueFunction = (path: string): boolean => {
  return Array.contains(EFFECT_VALUE_FUNCTIONS, path) || pipe(path, String.startsWith(LOGGER_PREFIX));
};

/**
 * The path of the `Effect` function that runs what it is given, which a node is or is the call of: `Effect.flatMap` for
 * `Effect.flatMap` and for `Effect.flatMap(…)`.
 */
const effectFunctionName = (scope: MakeScope, node: ESTree.Node): Option.Option<string> => {
  const function_ = isCall(node) ? node.callee : node;

  return Option.filter(referencePath(scope.references, function_), (path) => {
    return pipe(path, String.startsWith('Effect.')) && !isValueFunction(path);
  });
};

/**
 * The expressions a block statement returns: the argument of a `return` statement.
 */
const returnedByStatement = (statement: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.toArray(Option.fromNullishOr(argument));
    }),
    Match.orElse(Function.constant<readonly ESTree.Node[]>([])),
  );
};

/**
 * The expressions a function body returns: an expression body itself, or what the `return` statements of a block return.
 */
const returnedByBody = (body: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, returnedByStatement);
    }),
    Match.orElse((expression) => {
      return [expression];
    }),
  );
};

/**
 * The expressions a function returns, none for a node that is no function.
 */
const returnedBy = (runner: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(runner).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', ({ body }) => {
      return returnedByBody(body);
    }),
    Match.orElse(Function.constant<readonly ESTree.Node[]>([])),
  );
};

/**
 * Whether an argument of an `Effect` function holds a command that the function runs: the command itself, one in an
 * array (`Effect.all([command])`), or, for a function that runs what its callback returns, a command the callback returns.
 */
const holdsRunCommand = (scope: MakeScope, argument: ESTree.Node, runsCallback: boolean): boolean => {
  const written = unwrapSyntax(argument);

  return (
    isCommand(scope, written) ||
    Match.value(written).pipe(
      Match.discriminator('type')('ArrayExpression', ({ elements }) => {
        return Array.some(elements, (element) => {
          return Predicate.isNotNull(element) && isCommand(scope, element);
        });
      }),
      Match.orElse((other) => {
        return (
          runsCallback &&
          Array.some(returnedBy(other), (returned) => {
            return isCommand(scope, returned);
          })
        );
      }),
    )
  );
};

/**
 * Whether a call is an `Effect` function given a command in any argument: `Effect.map(command, f)`,
 * `Effect.andThen(effect, command)`, `Effect.flatMap(effect, () => command)`, or the step `Effect.andThen(command)` of
 * a pipeline.
 */
const isCommandGivenToEffect = (scope: MakeScope, call: ESTree.CallExpression): boolean => {
  return Option.exists(effectFunctionName(scope, call), (name) => {
    return Array.some(call.arguments, (argument) => {
      return holdsRunCommand(scope, argument, Array.contains(EFFECT_CALLBACK_RUNNERS, name));
    });
  });
};

/**
 * Whether the first step of a pipeline that is no `ChildProcess` combinator is an `Effect` function: the combinators keep
 * the pipeline a command, and any other step (`runProcess`, a helper of the service) takes it over.
 */
const firstTakingStepIsEffect = (scope: MakeScope, steps: readonly ESTree.Node[]): boolean => {
  return Option.exists(
    Array.findFirst(steps, (step) => {
      return !isCombinatorStep(scope, step);
    }),
    (step) => {
      return Option.isSome(effectFunctionName(scope, step));
    },
  );
};

/**
 * Whether a call is a pipeline that starts from a command and reaches an `Effect` function before any other step.
 */
const isPipedIntoEffect = (scope: MakeScope, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeline(scope.references, call), ({ source, steps }) => {
    return isCommand(scope, source) && firstTakingStepIsEffect(scope, steps);
  });
};

/**
 * Whether a node is `yield*` of a command, which spawns it and yields its handle. A plain `yield command` of another
 * kind of generator yields the value as it is.
 */
const isYieldedCommand = (scope: MakeScope, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('YieldExpression', ({ argument, delegate }) => {
      if (!delegate) {
        return false;
      }

      return Option.exists(Option.fromNullishOr(argument), (yielded) => {
        return isCommand(scope, yielded);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node runs a command as an effect, which spawns it and leaves its handle undrained: `yield*` of a command, a
 * command given to an `Effect` function (as an argument, in an array, or returned by the callback of one that runs it),
 * or a command piped into one before any step that takes it over.
 */
export const isCommandRunAsEffect = (scope: MakeScope, node: ESTree.Node): boolean => {
  if (isYieldedCommand(scope, node)) {
    return true;
  }

  if (!isCall(node)) {
    return false;
  }

  return isCommandGivenToEffect(scope, node) || isPipedIntoEffect(scope, node);
};
