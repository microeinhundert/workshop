import { Array, Boolean, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isDiscarded, isFinalizerValue } from '../../shared/lib/discarded-values.ts';
import { stepsAfterFileSystemBody } from '../../shared/lib/effect-fn-file-system-steps.ts';
import type { HandlerReferences } from '../../shared/lib/failing-handlers.ts';
import { inspectsAndDiscardsDataFirst, keepsFileSystemFailure, sequencesFileSystem } from '../../shared/lib/file-system-failure.ts';
import { importedNames } from '../../shared/lib/imported-names.ts';
import type { LoggingReferences } from '../../shared/lib/logging-handlers.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { swallowingFnSteps, swallowingStep, swallowsDataFirst } from '../../shared/lib/swallowing-steps.ts';

/**
 * The schema of an option that lists imported functions: a bare name, or a name with the module specifier of the import.
 */
const IMPORTED_NAMES_SCHEMA = {
  items: {
    oneOf: [
      {
        type: 'string',
      },
      {
        additionalProperties: false,
        properties: {
          from: {
            type: 'string',
          },
          name: {
            type: 'string',
          },
        },
        required: ['name'],
        type: 'object',
      },
    ],
  },
  type: 'array',
};

/**
 * Whether a `pipe` of a file system call, or one that runs a file system call after its value, ends in a swallowing step.
 */
const pipesIntoSwallow = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    return Option.exists(swallowingStep(references, steps, isDiscarded(references, call)), (swallowing) => {
      const before = Array.takeWhile(steps, (step) => {
        return step !== swallowing;
      });

      return keepsFileSystemFailure(references, value) || sequencesFileSystem(references, before);
    });
  });
};

/**
 * Whether a call swallows the failure of a file system call: a `pipe` of the call whose first step is a swallowing
 * handler, or such a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = pipesIntoSwallow(references, call);

  const dataFirst = swallowsDataFirst(references, call, (node) => {
    return keepsFileSystemFailure(references, node);
  });

  return Boolean.some([piped, dataFirst, inspectsAndDiscardsDataFirst(references, call)]);
};

/**
 * Bans swallowing the `PlatformError` of a `FileSystem` call whole, where usually only a missing file was meant.
 *
 * Reported (a `pipe` of the call, or the handler called data-first on it, also behind `Effect.map`, `Effect.tap`,
 * `Effect.as`, `Effect.asVoid`, `Effect.andThen`, `Effect.flatMap`, `Effect.annotateLogs`, `Effect.withSpan`,
 * `Effect.mapError` (the mapped failure is still dropped) and a `tapError`, `tapErrorTag` or `tapCause` that does not
 * log, or a `tapErrorTag` of another tag):
 * - `Effect.orElseSucceed`, `Effect.option`, `Effect.ignore`, `Effect.ignoreCause`, and an untagged `Effect.catch` whose
 *   handler does not fail on every path.
 * - `Effect.match` and `Effect.matchEffect` whose `onFailure` takes no error (a function without a parameter,
 *   `Function.constFalse`, `Function.constant(…)`).
 * - `Effect.catchTag` of `'PlatformError'` (or an array holding it) and `Effect.catchTags({ PlatformError: … })` whose
 *   handler recovers; `Effect.catchReason` and `Effect.catchReasons` of `'PlatformError'` whose `Unknown` reason (the
 *   catch-all for every errno the adapter does not map) recovers.
 * - The fallback (the last, optional argument) of `catchTag`, `catchTags`, `catchReason` and `catchReasons` where it
 *   recovers an error the handler left: another tag's `PlatformError`, or the other reasons.
 * - `Effect.exit` and `Effect.result`, which hand the failure over as a value, only where the syntax tree shows the value
 *   is not inspected: the last step of a `yield*` statement whose result nothing reads, the value a finalizer returns
 *   (the release of `Effect.acquireRelease`, `Effect.addFinalizer`, `Effect.onExit`) or is (`Effect.ensuring`), or
 *   followed by `Effect.asVoid`, `Effect.as(…)` or `Effect.map(() => …)`.
 * - A swallowing step passed after the generator body of `Effect.fn` or `Effect.fnUntraced` where the body calls the file
 *   system (after an options object such as `{ self }` too), judged like the steps of a `pipe`; a function step
 *   (`(effect, …args) => effect.pipe(…)`) by what it returns where its first parameter is the effect.
 *
 * Exempt:
 * - A handler that fails again on every path (`Effect.fail(…)`, a step that ends in one, a call of a function of the
 *   module that returns one), so it maps the failure instead of recovering it; the option `failingHandlerFactories`
 *   names imported functions whose call returns such a handler.
 * - A `tapError`, `tapErrorTag` of `'PlatformError'` (or a list holding it) or `tapCause` before the swallow whose handler logs on every returned path with
 *   `Effect.log`, `logInfo`, `logWarning`, `logError` or `logFatal` (`logDebug` and `logTrace` are filtered out at the
 *   default level), also in a function of the module it calls; the option `loggingHandlers` names imported logging
 *   helpers.
 * - An `Effect.exit` or `Effect.result` whose value is bound or mapped by a function that takes it, and a handler that
 *   returns a failure.
 *
 * Known limits:
 * - A rule reads one file: a handler factory or logging helper imported from another module is judged as one that
 *   recovers or does not log, unless an option names it (an entry is a bare name, or `{ name, from }` with the module
 *   specifier as written in the import).
 * - A file system call behind a function of the module is followed (a function declaration, a `const` function, or an
 *   `Effect.fn` body held by a `const`) up to three helpers deep, and counts what the helper recovers of single reasons,
 *   since a helper that recovers `NotFound` still lets every other reason through. A helper is not followed when
 *   it recovers the whole `PlatformError` on every path it returns (`Effect.orElseSucceed`, `ignore`, `ignoreCause`,
 *   `option`, a blind `match`, a `catch`, `catchTag` or `catchTags` of `'PlatformError'` whose handler is proven never to fail
 *   (or, for another tag, whose fallback is), or a `catchReason`/`catchReasons` of `'PlatformError'` whose fallback and
 *   reason handlers all are, after a logging `tapError` or not), no step after the recovery and no handler reaches the
 *   file system, and its body holds no file system call outside its returns (an `Effect.fn` with steps after its body is
 *   always followed). A handler is proven never to fail only as a function literal (not a generator) whose every returned
 *   branch, a ternary or logical expression split, is `Effect.succeed`, `succeedNone`, `succeedSome`, `sync`, `void` or
 *   a `log` (not `Effect.die`), or as a name or a call of a function of the module that does; a member, an imported name,
 *   an `Effect.gen` or `Effect.fn` handler and a `catchTags` that spreads its handlers count as ones that may fail, so the
 *   helper is followed. A helper that recovers whole leaves nothing for its caller to swallow. A helper that maps the
 *   failure to a typed one (`Effect.mapError`) still counts, so its caller's swallow is reported where the typed failure is meant (recover the
 *   reason in the helper, or log it). A function nested in the helper (a callback, a thunk), a helper imported from another
 *   module and a call through a method or a property are not followed (#1499).
 * - A file system call sequenced into a pipe (`Effect.andThen`, `flatMap`, `tap`, `zip`, `zipWith`, as an effect or as
 *   a function that returns one) is judged against the swallows after it; one run any other way (inside `Effect.all`, a
 *   `catch` handler) is not (#1509).
 * - A step the rule does not list (a user function, `Effect.catchTag` of another tag with no fallback) ends the
 *   judgement, so a swallow after it is not reported.
 *
 * Recover the reasons that are meant instead, `Effect.catchReason('PlatformError', 'NotFound', …)`
 * (`Effect.catchReasons` for several), or map the failure to a typed one (`Effect.mapError`). A finalizer may not fail, so
 * there the message names logging the rest with `Effect.tapError` and dropping it with `Effect.ignore`.
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references: HandlerReferences & LoggingReferences = {
      ...packageAndGlobalReferences(context.sourceCode, 'effect'),
      failingHandlerFactories: importedNames(context.options[0], 'failingHandlerFactories'),
      loggingHandlers: importedNames(context.options[0], 'loggingHandlers'),
    };

    return {
      CallExpression: (node) => {
        const { visitorKeys } = context.sourceCode;

        Array.forEach(swallowingFnSteps(references, visitorKeys, stepsAfterFileSystemBody(references, node)), (step) => {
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
    defaultOptions: [
      {
        failingHandlerFactories: [],
        loggingHandlers: [],
      },
    ],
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
    schema: [
      {
        additionalProperties: false,
        properties: {
          failingHandlerFactories: IMPORTED_NAMES_SCHEMA,
          loggingHandlers: IMPORTED_NAMES_SCHEMA,
        },
        type: 'object',
      },
    ],
    type: 'problem',
  },
});
