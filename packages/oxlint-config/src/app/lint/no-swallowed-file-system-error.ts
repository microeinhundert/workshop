import { Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { swallowedFileSystemCall } from '../../shared/lib/effect/swallowed-file-system-calls.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole, where usually only a missing file was meant.
 *
 * Reported where the recovery is the first step of a `pipe` of the call
 * (also `yield*` of one in `Effect.gen`), or is called data-first on it:
 * - `Effect.orElseSucceed`, `Effect.option`, `Effect.ignore`, `Effect.ignoreCause`.
 * - `Effect.catch` (`catchEager`) with a function none of whose returned branches fails again
 *   (`Effect.fail`, `failSync`, `failCause`, `failCauseSync`, `die`, a failure built there), or a
 *   `Function.constant(…)` of an effect that does not fail. A function that looks at the error may
 *   also end with an effect the file does not show, which counts as failing again: its own parameter
 *   (`return yield* error`), or what an imported function makes (`refuse(file, error)`), in a case
 *   of a `Match` or an `Option.match` too, not one it only runs before it ends with something else.
 * - `Effect.match` and `matchEager` whose `onFailure` is a function that reads no parameter or a constant function
 *   (`Function.constFalse`, `Function.constant(…)`), and `matchEffect` where such a one does not fail again.
 * - `Effect.catchTag('PlatformError', …)` and `Effect.catchTags({ PlatformError: … })` with such a handler.
 * - `Effect.catchReason('PlatformError', 'Unknown', …)` and
 *   `Effect.catchReasons('PlatformError', { Unknown: … })` with such a handler.
 * - A recovering `orElse` (the last argument) of those four that is handed a `PlatformError` or some of its reasons.
 *
 * After `exists`, which answers `false` for a missing file itself, such a recovery has its own message: all it can
 * still recover is a failure that is no answer (a permission failure, an `EIO`), which it turns into "not there".
 *
 * A handler, a table of handlers and a whole recovery may be written in place or bound to a name of
 * the file. What the file does not show is not judged: an imported handler, one that is a parameter,
 * one a call builds (`failedWith(…)`) and a generator. Neither is a recovery behind another step, a
 * function of the module that reaches the file system, `Effect.exit` and `Effect.result`.
 *
 * Recover the reasons that are meant instead,
 * `Effect.catchReason('PlatformError', 'NotFound', …)` (`Effect.catchReasons` for several),
 * or map the failure to a typed one (`Effect.mapError`), the one fix after `exists`.
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const swallowed = swallowedFileSystemCall(references, node);

        if (Option.isNone(swallowed)) {
          return;
        }

        context.report({
          messageId: isMemberNamed(swallowed.value, 'exists') ? 'swallowedExistsError' : 'swallowedFileSystemError',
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
      swallowedExistsError:
        '`exists` already answers `false` for a missing file, so this recovers only the failures that are no answer (a permission failure, an `EIO`) and turns them into "not there". Let the failure through, or map it to a typed one with `Effect.mapError`.',
      swallowedFileSystemError:
        "This recovers every `PlatformError` of the file system call (a permission failure, a broken link), or with the `Unknown` reason every errno the adapter does not map (`EIO`, `ENOSPC`), where usually only a missing file was meant. Recover the reason that is meant with `Effect.catchReason('PlatformError', 'NotFound', …)`, or map the failure to a typed one with `Effect.mapError`.",
    },
    type: 'problem',
  },
});
