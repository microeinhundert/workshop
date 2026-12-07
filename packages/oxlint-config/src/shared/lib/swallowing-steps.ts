import { Array, Boolean, Function, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import type { VisitorKeys } from './child-nodes.ts';
import { handlerFails, refailsInHandler } from './failing-handlers.ts';
import { handlerLogs } from './logging-handlers.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { fallbackRecovers, handlerNamed, isPlatformErrorTag, PLATFORM_ERROR_TAG, recoversUnmeantReasons, staticTags } from './platform-error-reasons.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The handlers that turn every failure into a value without looking at it: `orElseSucceed`, the untagged
 * `catch`, `option`, `ignore` and `ignoreCause`.
 */
const SWALLOWING_HANDLERS = ['Effect.catch', 'Effect.ignore', 'Effect.ignoreCause', 'Effect.option', 'Effect.orElseSucceed'];

/**
 * The handlers that fold the failure and the success into one value: swallowing when the failure handler does not look
 * at the error.
 */
const MATCHING_HANDLERS = ['Effect.match', 'Effect.matchEffect'];

/**
 * The steps that turn the failure into a value the caller can inspect (`Exit`, `Result`): swallowing only where the
 * value is then thrown away or mapped to a constant.
 */
const INSPECTING_STEPS = ['Effect.exit', 'Effect.result'];

/**
 * The steps that throw the value of the effect away.
 */
const DISCARDING_STEPS = ['Effect.as', 'Effect.asVoid'];

/**
 * The functions that return a constant whatever they are given.
 */
const CONSTANT_FUNCTIONS = ['Function.constFalse', 'Function.constNull', 'Function.constTrue', 'Function.constUndefined', 'Function.constVoid', 'Function.constant'];

/**
 * The steps that keep the failure of the effect they are applied to, so a handler after them still sees the file
 * system's `PlatformError`.
 */
export const FAILURE_KEEPING_STEPS = ['Effect.andThen', 'Effect.annotateLogs', 'Effect.as', 'Effect.asVoid', 'Effect.flatMap', 'Effect.map', 'Effect.tap', 'Effect.withSpan', 'Effect.zip', 'Effect.zipWith'];

/**
 * The steps that change or observe the failure without handling it: a swallowing step after them still drops it
 * (`Effect.mapError(toTyped), Effect.option` drops the typed failure), unless a `tapError` logs it first.
 */
export const FAILURE_PASSING_STEPS = ['Effect.mapError', 'Effect.tapCause', 'Effect.tapError', 'Effect.tapErrorTag'];

/**
 * The steps that observe the failure with a handler, and the position of that handler among the arguments of the
 * data-last form (`tapErrorTag('PlatformError', handler)` takes it second).
 */
const OBSERVING_STEPS: readonly (readonly [string, number])[] = [
  ['Effect.tapCause', 0],
  ['Effect.tapError', 0],
  ['Effect.tapErrorTag', 1],
];

/**
 * Whether a node is the effect a step is judged on: a file system call, or the parameter of a function step.
 */
type IsTarget = Predicate.Predicate<ESTree.Node>;

/**
 * Whether a call is `Effect.catchTag(tags, handler, fallback?)` that recovers a `PlatformError`, its arguments starting
 * at the given position: the handler of a tag list holding `'PlatformError'` recovers every reason of every file system
 * failure; the fallback of any other static tag list recovers the `PlatformError` the handler left.
 */
const catchTagRecovers = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  const tags = Option.filter(Array.get(call.arguments, start), (argument) => {
    return Option.isSome(staticTags(argument));
  });

  if (Option.isNone(tags)) {
    return false;
  }

  if (isPlatformErrorTag(tags.value)) {
    return Option.exists(Array.get(call.arguments, start + 1), (handler) => {
      return !handlerFails(references, handler);
    });
  }

  return fallbackRecovers(references, call.arguments[start + 2]);
};

/**
 * Whether a call is `Effect.catchTags({ … }, fallback?)` that recovers a `PlatformError`, its arguments starting at the
 * given position: the handler under `PlatformError` recovers, or, with no such key, the fallback does.
 */
const catchTagsRecovers = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  const cases = call.arguments[start];

  return Option.match(handlerNamed(cases, PLATFORM_ERROR_TAG), {
    onNone: () => {
      const isObject = Option.exists(Array.get(call.arguments, start), (argument) => {
        return isNodeOfType('ObjectExpression')(unwrapSyntax(argument));
      });

      return isObject && fallbackRecovers(references, call.arguments[start + 1]);
    },
    onSome: (handler) => {
      return !handlerFails(references, handler);
    },
  });
};

/**
 * Whether a call is a tagged catch (`catchTag`, `catchTags`, `catchReason`, `catchReasons`) that recovers a
 * `PlatformError` it should not, its arguments starting at the given position (1 when the effect comes first).
 */
const recoversPlatformError = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  if (isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return catchTagRecovers(references, call, start);
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchTags'])) {
    return catchTagsRecovers(references, call, start);
  }

  return recoversUnmeantReasons(references, call, start);
};

/**
 * Whether a handler never looks at the error: a function without a parameter, or a constant function
 * (`Function.constFalse`, `Function.constant(…)`).
 */
const ignoresError = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (handler) => {
      return handler.params.length === 0;
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return isReferenceTo(references, call.callee, CONSTANT_FUNCTIONS);
    }),
    Match.orElse((handler) => {
      return isReferenceTo(references, handler, CONSTANT_FUNCTIONS);
    }),
  );
};

/**
 * Whether the handler under a key of an options object recovers without looking at the error.
 */
const recoversBlindly = (references: References, options: ESTree.Node | undefined, name: string): boolean => {
  return Option.exists(handlerNamed(options, name), (handler) => {
    return !handlerFails(references, handler) && ignoresError(references, handler);
  });
};

/**
 * Whether a call is `Effect.match({ onFailure: () => …, … })` (or `matchEffect`) whose failure handler recovers without
 * looking at the error, its options at the given position.
 */
const matchRecovers = (references: References, call: ESTree.CallExpression, options: ESTree.Node | undefined): boolean => {
  return isReferenceTo(references, call.callee, MATCHING_HANDLERS) && recoversBlindly(references, options, 'onFailure');
};

/**
 * Whether a call is `Effect.match` or `Effect.matchEffect` data-first on the target, with a recovering failure handler.
 */
const matchesDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  return Option.exists(Array.head(call.arguments), isTarget) && matchRecovers(references, call, call.arguments[1]);
};

/**
 * Whether a step throws the value of the effect away or maps it to a constant: `Effect.asVoid`, `Effect.as(…)`,
 * `Effect.map(() => …)`.
 */
const isConstantStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, DISCARDING_STEPS)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, step.callee, DISCARDING_STEPS)) {
    return true;
  }

  return (
    isReferenceTo(references, step.callee, ['Effect.map']) &&
    Option.exists(Array.head(step.arguments), (mapper) => {
      return ignoresError(references, mapper);
    })
  );
};

/**
 * Whether a step is `Effect.exit` or `Effect.result`, which hand the failure over as a value.
 */
export const isInspectingStep = (references: References, node: ESTree.Node): boolean => {
  return isReferenceTo(references, unwrapSyntax(node), INSPECTING_STEPS);
};

/**
 * Whether a call of a swallowing handler recovers: any of them but an `Effect.catch` whose handler
 * fails on every path (#1171).
 */
const recoversWith = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, SWALLOWING_HANDLERS) && !refailsInHandler(references, call);
};

/**
 * Whether a step is a swallowing handler, called or passed as it is.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  return Boolean.some([recoversWith(references, step), matchRecovers(references, step, step.arguments[0]), recoversPlatformError(references, step, 0)]);
};

/**
 * Whether a tagged tap sees the `PlatformError`: `Effect.tapErrorTag` names its tag, or a list holding it, as the argument
 * at `start`; a tap of another tag never runs for it. The other observing steps see every failure.
 */
const seesPlatformError = (references: References, step: ESTree.CallExpression, start: number): boolean => {
  if (!isReferenceTo(references, step.callee, ['Effect.tapErrorTag'])) {
    return true;
  }

  return Option.exists(Array.get(step.arguments, start), isPlatformErrorTag);
};

/**
 * Whether a call is `Effect.tapError`, `Effect.tapErrorTag` of `'PlatformError'` or `Effect.tapCause` whose handler logs
 * the failure: what a swallowing step after it then drops is a failure that was reported, the best-effort shape the
 * rule's messages recommend. `start` is the position of the first argument after the effect (1 for the data-first form).
 */
export const isLoggingTap = (references: References, step: ESTree.CallExpression, start: number): boolean => {
  return Array.some(OBSERVING_STEPS, ([name, position]) => {
    if (!isReferenceTo(references, step.callee, [name]) || !seesPlatformError(references, step, start)) {
      return false;
    }

    return Option.exists(Array.get(step.arguments, start + position), (handler) => {
      return handlerLogs(references, handler);
    });
  });
};

/**
 * Whether a step leaves the failure of the effect it is applied to to the steps after it (`Effect.map(…)`,
 * `Effect.tap(…)`, `Effect.mapError(…)`, a `tapError` that does not log): a swallow after it is judged as if it were
 * not there. A `tapError` that logs ends the judgement.
 */
const isFailureKeepingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, step.callee, FAILURE_KEEPING_STEPS)) {
    return true;
  }

  return isReferenceTo(references, step.callee, FAILURE_PASSING_STEPS) && !isLoggingTap(references, step, 0);
};

/**
 * The step of a list that swallows the failure of the effect the list is applied to: the first step after the
 * failure-keeping ones, or an inspecting step (`Effect.exit`, `Effect.result`) whose value is then mapped to a constant
 * or, as the last step, discarded (`discarded`: whether the value of the whole list is thrown away). A `pipe` and the
 * steps after the body of an `Effect.fn` are judged alike.
 */
export const swallowingStep = (references: References, steps: readonly ESTree.Node[], discarded: boolean): Option.Option<ESTree.Node> => {
  const [first, ...rest] = Array.dropWhile(steps, (step) => {
    return isFailureKeepingStep(references, step);
  });

  if (Predicate.isUndefined(first)) {
    return Option.none();
  }

  if (!isInspectingStep(references, first)) {
    return Option.liftPredicate(first, (step) => {
      return isSwallowingStep(references, step);
    });
  }

  return Option.liftPredicate(first, () => {
    return Array.match(rest, {
      onEmpty: Function.constant(discarded),
      onNonEmpty: ([next]) => {
        return isConstantStep(references, next);
      },
    });
  });
};

/**
 * Whether a call swallows the failure of the target data-first: a swallowing handler called on it.
 */
export const swallowsDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  const recovered = recoversWith(references, call) && Option.exists(Array.head(call.arguments), isTarget);

  const catches = Option.exists(Array.head(call.arguments), isTarget) && recoversPlatformError(references, call, 1);

  return Boolean.some([recovered, catches, matchesDataFirst(references, call, isTarget)]);
};

/**
 * Whether a call swallows the failure of the effect a function step takes: it hands the effect data-first to a swallowing
 * handler, or pipes it into one.
 */
const swallowsParameter = (references: References, call: ESTree.CallExpression, isEffect: IsTarget): boolean => {
  if (swallowsDataFirst(references, call, isEffect)) {
    return true;
  }

  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isEffect(value)) {
      return false;
    }

    return Option.isSome(swallowingStep(references, steps, false));
  });
};

/**
 * Whether a function step passed after the body of an `Effect.fn` swallows the failure of the effect it takes as its
 * first parameter: it returns that parameter piped into, or handed data-first to, a swallowing handler.
 */
const functionStepSwallows = (references: References, visitorKeys: VisitorKeys, step: ESTree.Node): boolean => {
  if (!isRuntimeFunction(step)) {
    return false;
  }

  const parameter = step.params[0];

  if (parameter?.type !== 'Identifier') {
    return false;
  }

  return Array.some(
    returnedExpressions(
      {
        visitorKeys,
      },
      step,
    ),
    (expression) => {
      const returned = unwrapSyntax(expression);

      return (
        returned.type === 'CallExpression' &&
        swallowsParameter(references, returned, (node) => {
          const target = unwrapSyntax(node);

          return target.type === 'Identifier' && target.name === parameter.name;
        })
      );
    },
  );
};

/**
 * Whether a step passed after the body of an `Effect.fn` is a function, not a `pipe` step.
 */
const isFunctionStep = (step: ESTree.Node): boolean => {
  return isRuntimeFunction(unwrapSyntax(step));
};

/**
 * The steps after the body of an `Effect.fn` that swallow the failure of its file system calls: a function step judged
 * on what it returns, the other steps as the steps of a `pipe`.
 */
export const swallowingFnSteps = (references: References, visitorKeys: VisitorKeys, steps: readonly ESTree.Node[]): readonly ESTree.Node[] => {
  return [
    ...Array.filter(Array.filter(steps, isFunctionStep), (step) => {
      return functionStepSwallows(references, visitorKeys, unwrapSyntax(step));
    }),
    ...Option.toArray(swallowingStep(references, Array.filter(steps, Predicate.not(isFunctionStep)), false)),
  ];
};

/**
 * Whether a step forwards the failure of the effect it is applied to to the steps after it, whatever it does with it
 * first: a failure-keeping step, or a step that changes or observes the failure, a logging tap included.
 */
const isFailureForwardingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, [...FAILURE_KEEPING_STEPS, ...FAILURE_PASSING_STEPS]);
};

/**
 * Whether an effect recovers the whole failure of the effect it wraps, so that nothing of it is left for a handler after
 * it: a `pipe` whose first step after the forwarding ones (a logging `tapError` included) is a swallowing handler, or a
 * swallowing handler called data-first (`Effect.orElseSucceed(Effect.tapError(read, log), () => value)`). The recovery of
 * one reason (`Effect.catchReason('PlatformError', 'NotFound', …)`) is not one.
 */
export const recoversWholeFailure = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (swallowsDataFirst(references, call, Function.constTrue)) {
    return true;
  }

  return Option.exists(pipeCall(references, call), ({ steps }) => {
    const [first] = Array.dropWhile(steps, (step) => {
      return isFailureForwardingStep(references, step);
    });

    return Predicate.isNotUndefined(first) && isSwallowingStep(references, first);
  });
};
