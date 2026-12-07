import { Array, Boolean, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Options } from 'vite-plus/lint/plugins';

import { isDiscarded, isFinalizerValue } from '../../shared/lib/discarded-values.ts';
import { stepsAfterFileSystemBody } from '../../shared/lib/effect-fn-file-system-steps.ts';
import type { HandlerReferences } from '../../shared/lib/failing-handlers.ts';
import { isFileSystemCall } from '../../shared/lib/file-system-calls.ts';
import { type ImportedName, importedNames } from '../../shared/lib/imported-names.ts';
import type { LoggingReferences } from '../../shared/lib/logging-handlers.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { failureKeepingSource, inspectsAndDiscardsDataFirst, swallowingFnSteps, swallowingStep, swallowsDataFirst } from '../../shared/lib/swallowing-steps.ts';

/**
 * The imported functions a rule option names (`failingHandlerFactories`, `loggingHandlers`).
 */
const optionNames = (option: Options[number] | undefined, key: string): readonly ImportedName[] => {
  return Predicate.hasProperty(option, key) ? importedNames(option[key]) : [];
};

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
 * Whether a `pipe` of a file system call ends in a swallowing step.
 */
const pipesIntoSwallow = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    return isFileSystemCall(references, failureKeepingSource(references, value)) && Option.isSome(swallowingStep(references, steps, isDiscarded(references, call)));
  });
};

/**
 * Whether a call swallows the failure of a file system call: a `pipe` of the call whose first step is a swallowing
 * handler, or such a handler called data-first on it.
 */
const swallowsFileSystemError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = pipesIntoSwallow(references, call);

  const dataFirst = swallowsDataFirst(references, call, (node) => {
    return isFileSystemCall(references, failureKeepingSource(references, node));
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
 * `Effect.as`) and after `Effect.mapError` (the mapped failure is still dropped) or an `Effect.tapError` that does not log,
 * and data-first. A `tapError` exempts the swallow after it only where its handler logs: an `Effect.log*` call in an expression
 * it returns, also in a function of the same module it calls (an import is not read). `Effect.exit` and `Effect.result` hand the failure over as a value, so they are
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
 * A rule reads one file, so a handler factory imported from another module (`failedWith('Could not read')`) is judged
 * as one that recovers; the option `failingHandlerFactories` names the imported functions whose call returns a handler
 * that fails, which then count as failing.
 */
export const noSwallowedFileSystemError = defineRule({
  create: (context) => {
    const references: HandlerReferences & LoggingReferences = {
      ...packageAndGlobalReferences(context.sourceCode, 'effect'),
      failingHandlerFactories: optionNames(context.options[0], 'failingHandlerFactories'),
      loggingHandlers: optionNames(context.options[0], 'loggingHandlers'),
    };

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
