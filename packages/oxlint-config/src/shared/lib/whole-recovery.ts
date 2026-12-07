import { Array, Boolean, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { handlerMayFail } from './failing-handlers.ts';
import { isNodeOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { handlerNamed, isPlatformErrorTag, PLATFORM_ERROR_TAG, staticTags } from './platform-error-reasons.ts';
import { isReferenceTo, type References } from './references.ts';
import { ignoresError, isFailureForwardingStep, MATCHING_HANDLERS } from './swallowing-steps.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The handlers that recover the whole failure whatever it is and however they are called: nothing of it is left after them.
 */
const WHOLE_RECOVERY_HANDLERS = ['Effect.ignore', 'Effect.ignoreCause', 'Effect.option', 'Effect.orElseSucceed'];

/**
 * Whether a node is an effect: the one a pipe's steps or a helper's returns are judged on.
 */
type IsTarget = Predicate.Predicate<ESTree.Node>;

/**
 * Whether a handler is given and is proven never to fail, on any path ({@link handlerMayFail}): it recovers whatever it is
 * called for. A handler the rule cannot read (a ternary that fails on one branch, a member, an imported name, a generator
 * or `Effect.fn`) counts as one that may fail, and so do a missing handler and an `undefined` passed for it.
 */
const neverFails = (references: References, handler: ESTree.Node | undefined): boolean => {
  return !Predicate.isUndefined(handler) && !handlerMayFail(references, handler);
};

/**
 * Whether the `onFailure` handler of an options object never looks at the error and, for `Effect.matchEffect`, whose
 * handler returns an effect, never fails; the handler of `Effect.match` returns a plain value, which cannot fail.
 */
const matchesBlindly = (references: References, call: ESTree.CallExpression, options: ESTree.Node | undefined): boolean => {
  const returnsEffect = isReferenceTo(references, call.callee, ['Effect.matchEffect']);

  return Option.exists(handlerNamed(options, 'onFailure'), (handler) => {
    if (returnsEffect && !neverFails(references, handler)) {
      return false;
    }

    return ignoresError(references, handler);
  });
};

/**
 * Whether a call is `Effect.catchTag(tags, handler, fallback?)` that leaves no `PlatformError`, its arguments starting at
 * the given position: the handler of a list holding `'PlatformError'` never fails, or, for any other static list, the
 * fallback does not.
 */
const catchTagRecoversWhole = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  const tags = Option.filter(Array.get(call.arguments, start), (argument) => {
    return Option.isSome(staticTags(argument));
  });

  if (Option.isNone(tags)) {
    return false;
  }

  if (isPlatformErrorTag(tags.value)) {
    return neverFails(references, call.arguments[start + 1]);
  }

  return neverFails(references, call.arguments[start + 2]);
};

/**
 * Whether a call is `Effect.catchTags({ … }, fallback?)` that leaves no `PlatformError`: the handler under
 * `PlatformError` never fails, or, with no such key, the fallback does not.
 */
const catchTagsRecoversWhole = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  return Option.match(handlerNamed(call.arguments[start], PLATFORM_ERROR_TAG), {
    onNone: () => {
      const object = Array.get(call.arguments, start).pipe(Option.map(unwrapSyntax), Option.filter(isNodeOfType('ObjectExpression')));

      // A spread may bring a `PlatformError` handler the rule cannot see, so the fallback alone decides nothing.
      const spreads = Option.exists(object, ({ properties }) => {
        return Array.some(properties, (property) => {
          return property.type === 'SpreadElement';
        });
      });

      if (spreads) {
        return false;
      }

      return Option.isSome(object) && neverFails(references, call.arguments[start + 1]);
    },
    onSome: (handler) => {
      return neverFails(references, handler);
    },
  });
};

/**
 * Whether every handler of the options object of `Effect.catchReasons` never fails.
 */
const reasonHandlersNeverFail = (references: References, cases: ESTree.Node | undefined): boolean => {
  const object = Predicate.isUndefined(cases) ? undefined : unwrapSyntax(cases);

  if (object?.type !== 'ObjectExpression') {
    return false;
  }

  return Array.every(object.properties, (property) => {
    return property.type === 'Property' && neverFails(references, property.value);
  });
};

/**
 * Whether a call is `Effect.catchReason('PlatformError', reason, handler, fallback)` or
 * `Effect.catchReasons('PlatformError', { … }, fallback)` that leaves no reason: the fallback answers every reason the
 * handlers do not name, so without one the others escape; the handlers must never fail either.
 */
const catchReasonRecoversWhole = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  if (!Option.exists(Array.get(call.arguments, start), isPlatformErrorTag)) {
    return false;
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchReasons'])) {
    return reasonHandlersNeverFail(references, call.arguments[start + 1]) && neverFails(references, call.arguments[start + 2]);
  }

  if (!isReferenceTo(references, call.callee, ['Effect.catchReason'])) {
    return false;
  }

  return Boolean.every([neverFails(references, call.arguments[start + 2]), neverFails(references, call.arguments[start + 3])]);
};

/**
 * Whether a call is a catching handler (`catch`, `catchTag`, `catchTags`, `catchReason`, `catchReasons`) that leaves
 * nothing of the failure, its arguments starting at the given position.
 */
const catchRecoversWhole = (references: References, call: ESTree.CallExpression, start: number): boolean => {
  if (isReferenceTo(references, call.callee, ['Effect.catch'])) {
    return neverFails(references, Array.last(call.arguments).pipe(Option.getOrUndefined));
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return catchTagRecoversWhole(references, call, start);
  }

  if (isReferenceTo(references, call.callee, ['Effect.catchTags'])) {
    return catchTagsRecoversWhole(references, call, start);
  }

  return catchReasonRecoversWhole(references, call, start);
};

/**
 * Whether a step recovers the whole failure of the effect it is applied to, whatever it is: `orElseSucceed`, `ignore`,
 * `ignoreCause`, `option`, a blind `match`, a `catch`, `catchTag` or `catchTags` whose handler (for a tag other than
 * `PlatformError`, its fallback) never fails on any path, and a `catchReason` or `catchReasons` of `PlatformError` with a
 * fallback. The arguments of a call start at the given position (1 when the effect comes first).
 */
const isWholeRecoveryStep = (references: References, node: ESTree.Node, start: number): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, ['Effect.ignore', 'Effect.ignoreCause', 'Effect.option'])) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, step.callee, WHOLE_RECOVERY_HANDLERS)) {
    return true;
  }

  if (isReferenceTo(references, step.callee, MATCHING_HANDLERS)) {
    return matchesBlindly(references, step, step.arguments[start]);
  }

  return catchRecoversWhole(references, step, start);
};

/**
 * Whether a pipe recovers the whole failure: its first step after the forwarding ones (a logging `tapError` included)
 * does, and no step from there on reaches the file system.
 */
const pipeRecoversWhole = (references: References, steps: readonly ESTree.Node[], reachesFileSystem: IsTarget): boolean => {
  const [first, ...rest] = Array.dropWhile(steps, (step) => {
    return isFailureForwardingStep(references, step);
  });

  if (Predicate.isUndefined(first) || !isWholeRecoveryStep(references, first, 0)) {
    return false;
  }

  return !Array.some([first, ...rest], reachesFileSystem);
};

/**
 * Whether an effect recovers the whole failure of the effect it wraps, so that nothing of it is left for a handler after
 * it: a `pipe` whose first step after the forwarding ones (a logging `tapError` included) recovers it whole
 * ({@link isWholeRecoveryStep}), or such a handler called data-first
 * (`Effect.orElseSucceed(Effect.tapError(read, log), () => value)`). Nothing in the handler or in a step after it may
 * reach the file system (`reachesFileSystem`: a later `Effect.andThen(fileSystem.remove(path))` brings a
 * `PlatformError` back). The recovery of one reason (`Effect.catchReason('PlatformError', 'NotFound', …)`), a
 * `catchReason` without a fallback, and a handler that fails on some path are not one.
 */
export const recoversWholeFailure = (references: References, node: ESTree.Node, reachesFileSystem: IsTarget): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isWholeRecoveryStep(references, call, 1)) {
    return !Array.some(Array.drop(call.arguments, 1), reachesFileSystem);
  }

  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return pipeRecoversWhole(references, steps, reachesFileSystem);
  });
};
