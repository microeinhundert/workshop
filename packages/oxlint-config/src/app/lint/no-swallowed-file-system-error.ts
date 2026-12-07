import { Array, Boolean, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { VisitorKeys } from '../../shared/lib/child-nodes.ts';
import { isDiscarded, isFinalizerValue } from '../../shared/lib/discarded-values.ts';
import { stepsAfterFileSystemBody } from '../../shared/lib/effect-fn-file-system-steps.ts';
import { handlerFails, refailsInHandler } from '../../shared/lib/failing-handlers.ts';
import { isFileSystemCall } from '../../shared/lib/file-system-calls.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { handlerNamed, isPlatformErrorTag, PLATFORM_ERROR_TAG, recovers, recoversUnknownReason } from '../../shared/lib/platform-error-reasons.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/result-functions.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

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
const FAILURE_KEEPING_STEPS = ['Effect.andThen', 'Effect.as', 'Effect.asVoid', 'Effect.flatMap', 'Effect.map', 'Effect.tap'];

/**
 * Whether a node is the effect a step is judged on: a file system call, or the parameter of a function step.
 */
type IsTarget = Predicate.Predicate<ESTree.Node>;

/**
 * Whether a call is `Effect.catchReason` or `Effect.catchReasons` of `'PlatformError'` data-first on the target,
 * recovering the `Unknown` reason.
 */
const recoversUnknownDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  return Option.exists(Array.head(call.arguments), isTarget) && recoversUnknownReason(references, call, 1);
};

/**
 * Whether a step is `Effect.catchTag('PlatformError', …)`, which recovers every reason of every file system failure.
 */
const isPlatformErrorCatch = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, ['Effect.catchTag'])) {
    return false;
  }

  const recoversEverything = Option.exists(Array.get(step.arguments, 1), (handler) => {
    return !handlerFails(references, handler);
  });

  return recoversEverything && Option.exists(Array.head(step.arguments), isPlatformErrorTag);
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
 * Whether a step is `Effect.match({ onFailure: () => …, … })` (or `matchEffect`) or `Effect.catchTags({ PlatformError: … })`
 * that recovers, not applied to an effect yet.
 */
const isRecoveringOptionsCall = (references: References, call: ESTree.CallExpression, options: ESTree.Node | undefined): boolean => {
  if (isReferenceTo(references, call.callee, MATCHING_HANDLERS)) {
    return recoversBlindly(references, options, 'onFailure');
  }

  return isReferenceTo(references, call.callee, ['Effect.catchTags']) && recovers(references, options, PLATFORM_ERROR_TAG);
};

/**
 * Whether a call is `Effect.match`, `Effect.matchEffect` or `Effect.catchTags` data-first on the target, with a
 * recovering handler.
 */
const recoversDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  return Option.exists(Array.head(call.arguments), isTarget) && isRecoveringOptionsCall(references, call, call.arguments[1]);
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
const isInspectingStep = (references: References, node: ESTree.Node): boolean => {
  return isReferenceTo(references, unwrapSyntax(node), INSPECTING_STEPS);
};

/**
 * Whether a call is `Effect.exit(fileSystem.…(…))` or `Effect.result(…)` whose value is discarded.
 */
const inspectsAndDiscardsDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  const onFileSystem = Option.exists(Array.head(call.arguments), (first) => {
    return isFileSystemCall(references, first);
  });

  return Boolean.every([isReferenceTo(references, call.callee, INSPECTING_STEPS), isDiscarded(references, call), onFileSystem]);
};

/**
 * Whether a call is `Effect.catchTag(target, 'PlatformError', …)`, data-first.
 */
const catchesDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), isTarget) && Option.exists(Array.get(call.arguments, 1), isPlatformErrorTag);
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

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS) || isPlatformErrorCatch(references, step)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  return Boolean.some([recoversWith(references, step), isRecoveringOptionsCall(references, step, step.arguments[0]), recoversUnknownReason(references, step, 0)]);
};

/**
 * Whether a step keeps the failure of the effect it is applied to (`Effect.map(…)`, `Effect.tap(…)`).
 */
const isFailureKeepingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  return step.type === 'CallExpression' && isReferenceTo(references, step.callee, FAILURE_KEEPING_STEPS);
};

/**
 * The step of a list that swallows the failure of the effect the list is applied to: the first step after the
 * failure-keeping ones, or an inspecting step (`Effect.exit`, `Effect.result`) whose value is then mapped to a constant
 * or, as the last step, discarded (`discarded`: whether the value of the whole list is thrown away). A `pipe` and the
 * steps after the body of an `Effect.fn` are judged alike.
 */
const swallowingStep = (references: References, steps: readonly ESTree.Node[], discarded: boolean): Option.Option<ESTree.Node> => {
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
 * Whether a `pipe` of a file system call ends in a swallowing step.
 */
const pipesIntoSwallow = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    return isFileSystemCall(references, value) && Option.isSome(swallowingStep(references, steps, isDiscarded(references, call)));
  });
};

/**
 * Whether a call swallows the failure of the target data-first: a swallowing handler called on it.
 */
const swallowsDataFirst = (references: References, call: ESTree.CallExpression, isTarget: IsTarget): boolean => {
  const recovered = recoversWith(references, call) && Option.exists(Array.head(call.arguments), isTarget);

  return Boolean.some([recovered, catchesDataFirst(references, call, isTarget), recoversDataFirst(references, call, isTarget), recoversUnknownDataFirst(references, call, isTarget)]);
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
const swallowingFnSteps = (references: References, visitorKeys: VisitorKeys, steps: readonly ESTree.Node[]): readonly ESTree.Node[] => {
  return [
    ...Array.filter(Array.filter(steps, isFunctionStep), (step) => {
      return functionStepSwallows(references, visitorKeys, unwrapSyntax(step));
    }),
    ...Option.toArray(swallowingStep(references, Array.filter(steps, Predicate.not(isFunctionStep)), false)),
  ];
};

/**
 * Whether a call swallows the failure of a file system call: a `pipe` of the call whose first step is a swallowing
 * handler, or such a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = pipesIntoSwallow(references, call);

  const dataFirst = swallowsDataFirst(references, call, (node) => {
    return isFileSystemCall(references, node);
  });

  return Boolean.some([piped, dataFirst, inspectsAndDiscardsDataFirst(references, call)]);
};

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole: `fileSystem.readDirectory(folder)` piped straight
 * into `Effect.orElseSucceed`, `Effect.option`, an untagged `Effect.catch` (an `Effect.catch` whose
 * handler fails again on every path recovers nothing and is allowed) or
 * `Effect.catchTag('PlatformError', …)`, `Effect.ignore`, `Effect.ignoreCause`, `Effect.match` or `Effect.matchEffect`
 * whose `onFailure` takes no error (a function without a parameter, `Function.constFalse`, `Function.constant(…)`) or
 * `Effect.catchTags({ PlatformError: … })`, also after steps that keep the failure (`Effect.map`, `Effect.tap`,
 * `Effect.as`), and data-first. `Effect.exit` and `Effect.result` hand the failure over as a value, so they are
 * reported only where the syntax tree shows the value is not inspected: the last step of a `yield*` statement whose
 * result nothing reads, the value a finalizer returns (the release of `Effect.acquireRelease`, `Effect.addFinalizer`,
 * `Effect.onExit`) or is (`Effect.ensuring`), or followed by `Effect.asVoid`, `Effect.as(…)` or `Effect.map(() => …)`; one whose value is bound
 * or mapped by a function that takes it is left alone, as is a handler that returns a failure.
 * `Effect.catchReason('PlatformError', 'Unknown', …)` and `Effect.catchReasons('PlatformError', { Unknown: … })` are reported
 * too where the handler of the `Unknown` reason (the catch-all for every errno the adapter does not map) recovers: it is no
 * "not found" answer, so fail it or log it instead.
 * Such a handler recovers every reason (a permission failure, a broken link) where usually only a missing file was meant. Recover the reasons that are meant,
 * `Effect.catchReason('PlatformError', 'NotFound', …)` (`Effect.catchReasons` for several), or map the failure to a typed one (`Effect.mapError`).
 * A finalizer may not fail (except that of `Effect.onExit`), so there the message names logging the rest with
 * `Effect.tapError` and dropping it with `Effect.ignore` instead of `Effect.mapError`.
 * A swallowing step passed after the generator body of `Effect.fn` or `Effect.fnUntraced` is reported too where the body
 * calls the file system (after an options object such as `{ self }` too), since it recovers the failure of each such call:
 * the steps are judged like those of a `pipe`, and a function step (`(effect, …args) => effect.pipe(…)`) by what it
 * returns where its first parameter is the effect.
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const { visitorKeys } = context.sourceCode;

        Array.forEach(swallowingFnSteps(references, visitorKeys, stepsAfterFileSystemBody(references, visitorKeys, node)), (step) => {
          context.report({
            messageId: 'swallowedByEffectFn',
            node: step,
          });
        });

        if (!swallowsFileSystemError(references, node)) {
          return;
        }

        context.report({
          messageId: isFinalizerValue(references, node) ? 'swallowedInFinalizer' : 'swallowedFileSystemError',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow swallowing the PlatformError of a FileSystem call into a default.',
    },
    messages: {
      swallowedByEffectFn:
        "This step recovers every `PlatformError` of the file system calls in the body of this `Effect.fn` (a permission failure, a broken link) where usually only a missing file was meant. Recover the reason that is meant inside the body with `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one with `Effect.mapError`.",
      swallowedFileSystemError:
        "This recovers every `PlatformError` of the file system call (a permission failure, a broken link) where usually only a missing file was meant. Recover the reason that is meant with `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one with `Effect.mapError`.",
      swallowedInFinalizer:
        "This throws away every `PlatformError` of the file system call in a finalizer (a permission failure, a broken link) where usually only a missing file was meant. Recover the reason that is meant with `Effect.catchReason('PlatformError', 'NotFound', …)`, and log the rest with `Effect.tapError` and an annotated `Effect.logWarning` before `Effect.ignore`, since a finalizer may not fail.",
    },
    type: 'problem',
  },
});
