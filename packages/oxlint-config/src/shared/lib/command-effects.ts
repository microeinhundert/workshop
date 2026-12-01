import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isCombinatorStep, isCommand, type MakeScope } from './child-process-options.ts';
import { isNodeOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { referencePath } from './references.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The `Effect` functions that take a value and not an effect to run (`Effect.succeed(command)` holds the command, it does
 * not evaluate it). A command given to any other `Effect` function is an effect it runs, or passes to one that does:
 * `map`, `timeout`, `zip`, `all`, `exit`, `result`.
 */
const EFFECT_VALUE_FUNCTIONS = ['Effect.annotateCurrentSpan', 'Effect.annotateLogsScoped', 'Effect.die', 'Effect.fail', 'Effect.failSync', 'Effect.fromNullishOr', 'Effect.isEffect', 'Effect.succeed', 'Effect.succeedSome', 'Effect.sync'];

/**
 * The prefix of the `Effect` loggers, which print what they are given and do not run it.
 */
const LOGGER_PREFIX = 'Effect.log';

/**
 * The `Effect` functions that take the elements to go through and a callback, so a command in the elements is a value
 * and only what the callback returns is run.
 */
const EFFECT_ITERABLE_FUNCTIONS = ['Effect.filter', 'Effect.filterMap', 'Effect.filterMapEffect', 'Effect.findFirst', 'Effect.findFirstFilter', 'Effect.forEach', 'Effect.partition', 'Effect.reduce', 'Effect.validate'];

/**
 * The `Effect` functions that read the effects of an object given to them (`Effect.all({ a: command })`).
 */
const EFFECT_STRUCT_FUNCTIONS = ['Effect.all'];

/**
 * The `Effect` functions that take a callback that is no effect runner before the one that is, so only the last argument
 * is read (`Effect.reduce(elements, () => zero, step)`).
 */
const EFFECT_LAST_CALLBACK_RUNNERS = ['Effect.reduce'];

/**
 * The `Effect` functions whose callbacks return a value and not an effect to run: the callback of `map` returns the new
 * value, the cases of `match` the folded value, the one of `sync` the value it computes, the generator of `gen` the
 * result. A function whose only callbacks return an error, a cause, a predicate result or a `Filter` result
 * (`filterOrFail`, `failCauseSync`, `filterMap`) cannot return a command, so it need not be listed. Every other `Effect`
 * function runs the effect its callback returns, so a command a callback returns is spawned: `Effect.flatMap(effect, () =>
 * command)`, the cases of `catchTags`, the `onFailure` and `onSuccess` of `matchEffect`, the `orElse` of
 * `timeoutOrElse`, the body of `whileLoop`. Listing the few value callbacks, instead of the many runners, keeps a runner Effect adds reported.
 */
const EFFECT_VALUE_CALLBACK_FUNCTIONS = [
  'Effect.all',
  'Effect.failSync',
  'Effect.fn',
  'Effect.fnUntraced',
  'Effect.fnUntracedEager',
  'Effect.gen',
  'Effect.let',
  'Effect.map',
  'Effect.mapBoth',
  'Effect.mapBothEager',
  'Effect.mapEager',
  'Effect.mapError',
  'Effect.mapErrorEager',
  'Effect.match',
  'Effect.matchCause',
  'Effect.matchCauseEager',
  'Effect.matchEager',
  'Effect.orElseSucceed',
  'Effect.promise',
  'Effect.sync',
  'Effect.try',
  'Effect.tryPromise',
  'Effect.updateService',
  'Effect.withFiberSucceed',
  'Effect.zipWith',
];

/**
 * The name `effectFunctionName` gives the call of a curried `Effect.provideService(tag)`, whose own arguments are
 * `(effect, implementation)` or `(implementation)`.
 */
const CURRIED_PROVIDE_SERVICE = 'Effect.provideService(tag)';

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
  const function_ = isNodeOfType('CallExpression')(node) ? node.callee : node;

  if (isNodeOfType('CallExpression')(function_) && Option.contains(referencePath(scope.references, function_.callee), 'Effect.provideService')) {
    return Option.some(CURRIED_PROVIDE_SERVICE);
  }

  return Option.filter(referencePath(scope.references, function_), (path) => {
    return pipe(path, String.startsWith('Effect.')) && !isValueFunction(path);
  });
};

/**
 * The statements nested in a statement, which a function body can return from: the branches of `if`, the blocks of `try`,
 * the cases of `switch`, the bodies of loops and labels.
 */
const nestedStatements = (statement: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return body;
    }),
    Match.discriminator('type')('IfStatement', ({ alternate, consequent }) => {
      return [consequent, ...Option.toArray(Option.fromNullishOr(alternate))];
    }),
    Match.discriminator('type')('TryStatement', ({ block, finalizer, handler }) => {
      return [block, ...Option.toArray(Option.fromNullishOr(handler)), ...Option.toArray(Option.fromNullishOr(finalizer))];
    }),
    Match.discriminator('type')('CatchClause', ({ body }) => {
      return [body];
    }),
    Match.discriminator('type')('SwitchStatement', ({ cases }) => {
      return Array.flatMap(cases, ({ consequent }) => {
        return consequent;
      });
    }),
    Match.discriminator('type')('DoWhileStatement', 'ForInStatement', 'ForOfStatement', 'ForStatement', 'LabeledStatement', 'WhileStatement', ({ body }) => {
      return [body];
    }),
    Match.orElse(Function.constant<readonly ESTree.Node[]>([])),
  );
};

/**
 * The expressions a statement returns: the argument of a `return` statement, and those of the statements nested in it,
 * though not of a function declared inside.
 */
const returnedByStatement = (statement: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.toArray(Option.fromNullishOr(argument));
    }),
    Match.orElse((other) => {
      return Array.flatMap(nestedStatements(other), returnedByStatement);
    }),
  );
};

/**
 * The expressions a function body returns: an expression body itself, or what the `return` statements of a block return.
 */
const returnedByBody = (body: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', returnedByStatement),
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
 * How an argument is read: whether a command in it is run, whether a command its callbacks return is, and whether an
 * object holds effects in its properties.
 */
interface ArgumentReading {
  readonly callbacks: boolean;
  readonly effects: boolean;
  readonly struct: boolean;
}

/**
 * Whether a node is a function.
 */
const isFunction = (node: ESTree.Node): boolean => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
};

/**
 * Whether a command is among the values a function returns.
 */
const returnsCommand = (scope: MakeScope, runner: ESTree.Node): boolean => {
  return Array.some(returnedBy(runner), (returned) => {
    return isCommand(scope, returned);
  });
};

/**
 * Whether an object given to an `Effect` function holds a command that is run: an effect of the struct of `Effect.all`,
 * or a command returned by a function of the cases and options of a function that runs its callbacks.
 */
const objectHoldsRunCommand = (scope: MakeScope, properties: ESTree.ObjectExpression['properties'], reading: ArgumentReading): boolean => {
  return Array.some(properties, (property) => {
    return Match.value(property).pipe(
      Match.discriminator('type')('Property', ({ value }) => {
        const written = unwrapSyntax(value);

        if (isFunction(written)) {
          return reading.callbacks && returnsCommand(scope, written);
        }

        return reading.struct && isCommand(scope, written);
      }),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * Whether an argument of an `Effect` function holds a command that the function runs: the command itself, one in an
 * array (`Effect.all([command])`) or an object (`Effect.all({ a: command })`), or, for a function that runs what its
 * callbacks return, a command a callback, or a function of an object, returns.
 */
const holdsRunCommand = (scope: MakeScope, argument: ESTree.Node, reading: ArgumentReading): boolean => {
  const written = unwrapSyntax(argument);

  return Match.value(written).pipe(
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return (
        reading.effects &&
        Array.some(elements, (element) => {
          return Predicate.isNotNull(element) && isCommand(scope, element);
        })
      );
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return objectHoldsRunCommand(scope, properties, reading);
    }),
    Match.orElse((other) => {
      if (reading.effects && isCommand(scope, other)) {
        return true;
      }

      return reading.callbacks && returnsCommand(scope, other);
    }),
  );
};

/**
 * Whether the argument at an index is the effect of a function that takes an effect in some arguments and a value in the
 * others, by the length of the call (data-first, or data-last without the effect): the value of `Effect.as(effect, value)`
 * and `Effect.as(value)`, the implementation of `provideService`, and the values of `annotateLogs` are held, not run.
 */
const isEffectPosition = (name: string, length: number, index: number): boolean => {
  return Match.value(name).pipe(
    Match.when(Match.is('Effect.annotateLogs', 'Effect.annotateSpans', 'Effect.as'), () => {
      return index === 0 && length >= 2;
    }),
    Match.when(CURRIED_PROVIDE_SERVICE, () => {
      return index === 0 && length === 2;
    }),
    Match.when('Effect.provideService', () => {
      return index === 0 && length >= 3;
    }),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Whether the argument at an index is a callback whose returned effect the function runs: any argument of an `Effect`
 * function whose callbacks are not value callbacks, but for the last one of those that take a callback that is no runner
 * before it.
 */
const isCallbackPosition = (name: string, length: number, index: number): boolean => {
  if (Array.contains(EFFECT_VALUE_CALLBACK_FUNCTIONS, name)) {
    return false;
  }

  return !Array.contains(EFFECT_LAST_CALLBACK_RUNNERS, name) || index === length - 1;
};

/**
 * How the argument at an index of an `Effect` function call is read, by the position it holds in the signatures of the
 * function.
 */
const readingOfArgument = (name: string, length: number, index: number): ArgumentReading => {
  return {
    callbacks: isEffectPosition(name, length, index) && isCallbackPosition(name, length, index),
    effects: !Array.contains(EFFECT_ITERABLE_FUNCTIONS, name) && isEffectPosition(name, length, index),
    struct: Array.contains(EFFECT_STRUCT_FUNCTIONS, name),
  };
};

/**
 * Whether a call is an `Effect` function given a command in an argument it runs: `Effect.map(command, f)`,
 * `Effect.andThen(effect, command)`, `Effect.flatMap(effect, () => command)`, or the step `Effect.andThen(command)` of
 * a pipeline. The value arguments (`Effect.as(effect, value)`, `Effect.provideService(effect, tag, value)`) are not run.
 */
const isCommandGivenToEffect = (scope: MakeScope, call: ESTree.CallExpression): boolean => {
  return Option.exists(effectFunctionName(scope, call), (name) => {
    return Array.some(call.arguments, (argument, index) => {
      return holdsRunCommand(scope, argument, readingOfArgument(name, call.arguments.length, index));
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
  return Option.exists(pipeCall(scope.references, call), ({ steps, value }) => {
    return isCommand(scope, value) && firstTakingStepIsEffect(scope, steps);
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
 * command given to an `Effect` function (as an argument, in an array or object, or returned by the callback of one that
 * runs it), or a command piped into one before any step that takes it over.
 */
export const isCommandRunAsEffect = (scope: MakeScope, node: ESTree.Node): boolean => {
  if (isYieldedCommand(scope, node)) {
    return true;
  }

  if (!isNodeOfType('CallExpression')(node)) {
    return false;
  }

  return isCommandGivenToEffect(scope, node) || isPipedIntoEffect(scope, node);
};
