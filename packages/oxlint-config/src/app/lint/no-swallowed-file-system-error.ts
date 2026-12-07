import { Array, Boolean, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { stepsAfterFileSystemBody } from '../../shared/lib/effect-fn-file-system-steps.ts';
import { handlerFails, refailsInHandler } from '../../shared/lib/failing-handlers.ts';
import { isFileSystemCall } from '../../shared/lib/file-system-calls.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { handlerNamed, isPlatformErrorTag, PLATFORM_ERROR_TAG, recovers, recoversUnknownReason } from '../../shared/lib/platform-error-reasons.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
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
 * Whether a call is `Effect.catchReason` or `Effect.catchReasons` of `'PlatformError'` data-first on a file system call,
 * recovering the `Unknown` reason.
 */
const recoversUnknownDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    Option.exists(Array.head(call.arguments), (first) => {
      return isFileSystemCall(references, first);
    }) && recoversUnknownReason(references, call, 1)
  );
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
 * Whether a call is `Effect.match`, `Effect.matchEffect` or `Effect.catchTags` data-first on a file system call, with a
 * recovering handler.
 */
const recoversDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    Option.exists(Array.head(call.arguments), (first) => {
      return isFileSystemCall(references, first);
    }) && isRecoveringOptionsCall(references, call, call.arguments[1])
  );
};

/**
 * A call that takes a finalizer, with the finalizer's argument position (negative counts from the end).
 */
type FinalizerPosition = readonly [callee: string, position: number];

/**
 * The calls that take a finalizer function, whose returned value is thrown away (`Effect.acquireRelease` may take
 * options after its release; `Effect.onExit` is piped or data-first).
 */
const FINALIZER_FUNCTIONS: readonly FinalizerPosition[] = [
  ['Effect.acquireRelease', 1],
  ['Effect.addFinalizer', 0],
  ['Effect.onExit', -1],
];

/**
 * The calls that take a finalizer effect, whose value is thrown away.
 */
const FINALIZER_EFFECTS: readonly FinalizerPosition[] = [['Effect.ensuring', -1]];

/**
 * Whether a node is the finalizer argument of a call of one of the given functions, at the position each takes it.
 */
const isFinalizerOf = (references: References, node: ESTree.Node, positions: readonly FinalizerPosition[]): boolean => {
  const call = node.parent;

  if (call?.type !== 'CallExpression') {
    return false;
  }

  return Array.some(positions, ([callee, position]) => {
    return call.arguments.at(position) === node && isReferenceTo(references, call.callee, [callee]);
  });
};

/**
 * The function a node is returned from: the arrow function whose expression body it is, or the function whose block it
 * is the `return` of.
 */
const returningFunction = (node: ESTree.Node): ESTree.Node | undefined => {
  const parent = node.parent;

  if (parent?.type === 'ArrowFunctionExpression' && parent.body === node) {
    return parent;
  }

  if (parent?.type !== 'ReturnStatement') {
    return undefined;
  }

  return parent.parent?.parent ?? undefined;
};

/**
 * Whether a node is the value a finalizer returns (a release, `addFinalizer`, `onExit`) or is (`ensuring`).
 */
const isFinalizerValue = (references: References, node: ESTree.Node): boolean => {
  if (isFinalizerOf(references, node, FINALIZER_EFFECTS)) {
    return true;
  }

  const fn = returningFunction(node);

  return Predicate.isNotUndefined(fn) && isFinalizerOf(references, fn, FINALIZER_FUNCTIONS);
};

/**
 * Whether a node is an expression whose value nothing reads: `yield* effect;` as a statement, or the value a finalizer
 * (a release, `addFinalizer`, `onExit`, `ensuring`) returns.
 */
const isDiscarded = (references: References, node: ESTree.Node): boolean => {
  if (isFinalizerValue(references, node)) {
    return true;
  }

  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.discriminator('type')('YieldExpression', (yielded) => {
        return yielded.parent?.type === 'ExpressionStatement';
      }),
      Match.discriminator('type')('ExpressionStatement', Function.constTrue),
      Match.orElse(Function.constFalse),
    );
  });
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
 * Whether a call is `Effect.catchTag(fileSystem.…(…), 'PlatformError', …)`, data-first.
 */
const catchesDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  return (
    Option.exists(Array.head(call.arguments), (first) => {
      return isFileSystemCall(references, first);
    }) && Option.exists(Array.get(call.arguments, 1), isPlatformErrorTag)
  );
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
 * Whether a `pipe` of a file system call ends in a swallowing step: the first step after the failure-keeping ones, or an
 * inspecting step (`Effect.exit`, `Effect.result`) whose value is then discarded or mapped to a constant.
 */
const pipesIntoSwallow = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isFileSystemCall(references, value)) {
      return false;
    }

    const [first, ...rest] = Array.dropWhile(steps, (step) => {
      return isFailureKeepingStep(references, step);
    });

    if (Predicate.isUndefined(first)) {
      return false;
    }

    if (!isInspectingStep(references, first)) {
      return isSwallowingStep(references, first);
    }

    return Array.match(rest, {
      onEmpty: () => {
        return isDiscarded(references, call);
      },
      onNonEmpty: ([next]) => {
        return isConstantStep(references, next);
      },
    });
  });
};

/**
 * Whether a call swallows the failure of a file system call: a `pipe` of the call whose first step is a swallowing
 * handler, or such a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = pipesIntoSwallow(references, call);

  const dataFirst = pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return recoversWith(references, call) && isFileSystemCall(references, first);
    }),
  );

  return Boolean.some([piped, dataFirst, catchesDataFirst(references, call), recoversDataFirst(references, call), recoversUnknownDataFirst(references, call), inspectsAndDiscardsDataFirst(references, call)]);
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
 * calls the file system, since it recovers the failure of each such call.
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Array.forEach(stepsAfterFileSystemBody(references, context.sourceCode.visitorKeys, node), (step) => {
          if (isSwallowingStep(references, step)) {
            context.report({
              messageId: 'swallowedByEffectFn',
              node: step,
            });
          }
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
