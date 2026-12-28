import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { noAwaitedStreamCancel } from '../no-awaited-stream-cancel.ts';
import { noBareLayerProvide } from '../no-bare-layer-provide.ts';
import { noByteArithmetic } from '../no-byte-arithmetic.ts';
import { noCopiedCheckId } from '../no-copied-check-id.ts';
import { noDurationString } from '../no-duration-string.ts';
import { noEffectNumberGlobals } from '../no-effect-number-globals.ts';
import { noEffectPromise } from '../no-effect-promise.ts';
import { noForeverOverDelay } from '../no-forever-over-delay.ts';
import { noForkInLayer } from '../no-fork-in-layer.ts';
import { noGlobalThis } from '../no-global-this.ts';
import { noIgnoredTimeoutOption } from '../no-ignored-timeout-option.ts';
import { noImmediateDataLastCall } from '../no-immediate-data-last-call.ts';
import { noInlineCodec } from '../no-inline-codec.ts';
import { noInterpolatedJson } from '../no-interpolated-json.ts';
import { noManualSemaphorePermits } from '../no-manual-semaphore-permits.ts';
import { noModuleScopeFailure } from '../no-module-scope-failure.ts';
import { noModuleScopeRun } from '../no-module-scope-run.ts';
import { noNumberConstructor } from '../no-number-constructor.ts';
import { noOptionIteration } from '../no-option-iteration.ts';
import { noRawChildProcessSpawn } from '../no-raw-child-process-spawn.ts';
import { noRawGitCommand } from '../no-raw-git-command.ts';
import { noSensitiveLogAnnotations } from '../no-sensitive-log-annotations.ts';
import { noServiceConstructorImports } from '../no-service-constructor-imports.ts';
import { noSilentCommandFailure } from '../no-silent-command-failure.ts';
import { noSqlTransaction } from '../no-sql-transaction.ts';
import { noStaleFileSystemStandIn } from '../no-stale-file-system-stand-in.ts';
import { noStringifiedThrownValue } from '../no-stringified-thrown-value.ts';
import { noStructAssignExtraArgument } from '../no-struct-assign-extra-argument.ts';
import { noUncheckedDynamicRegexp } from '../no-unchecked-dynamic-regexp.ts';
import { noUncheckedNumberText } from '../no-unchecked-number-text.ts';
import { noUnitNamedSpanConstant } from '../no-unit-named-span-constant.ts';
import { noUnknownSystemErrorTag } from '../no-unknown-system-error-tag.ts';
import { noUnsafeEffectApis } from '../no-unsafe-effect-apis.ts';
import { noUntypedFolderWalk } from '../no-untyped-folder-walk.ts';
import { noUntypedOptionNoneFallback } from '../no-untyped-option-none-fallback.ts';
import { noUrlConstructor } from '../no-url-constructor.ts';
import { noWallClockElapsed } from '../no-wall-clock-elapsed.ts';

/**
 * Rules that ban an Effect or platform API, by the call, the constructor or the import: the calls the playbook
 * replaces. The bans of a form of code (wrappers, discarded failures, pipe forms) are in `effect-ban-form-rules.ts`.
 */
export const effectBanApiRules: RuleTable = {
  'no-awaited-stream-cancel': {
    level: 'error',
    rule: noAwaitedStreamCancel,
  },
  'no-bare-layer-provide': {
    level: 'error',
    rule: noBareLayerProvide,
  },
  'no-byte-arithmetic': {
    level: 'error',
    rule: noByteArithmetic,
  },
  'no-copied-check-id': {
    level: 'error',
    rule: noCopiedCheckId,
  },
  'no-duration-string': {
    level: 'error',
    rule: noDurationString,
  },
  'no-effect-number-globals': {
    level: 'error',
    rule: noEffectNumberGlobals,
  },
  'no-effect-promise': {
    level: 'error',
    rule: noEffectPromise,
  },
  'no-forever-over-delay': {
    level: 'error',
    rule: noForeverOverDelay,
  },
  'no-fork-in-layer': {
    level: 'error',
    rule: noForkInLayer,
  },
  'no-global-this': {
    level: [
      'error',
      {
        allow: ['process'],
      },
    ],
    note: "`process`: Effect ends the process only in `NodeRuntime.runMain`, after a signal or with a code other than 0 (`Runtime.errorExitCode` sets a failure's code), never after a success and never once the outputs have flushed; it offers no API that sets the environment or gives the user id or a thread's CPU time, and a module that runs before Effect loads has nothing else. `eslint/no-restricted-properties` reports `globalThis.process` in every file that does not state why it needs it, and the module of `node:process` reads every property of the global as it links, standard input included.",
    rule: noGlobalThis,
  },
  'no-ignored-timeout-option': {
    level: 'error',
    rule: noIgnoredTimeoutOption,
  },
  'no-immediate-data-last-call': {
    level: 'error',
    rule: noImmediateDataLastCall,
  },
  'no-inline-codec': {
    level: 'error',
    rule: noInlineCodec,
  },
  'no-interpolated-json': {
    level: 'error',
    rule: noInterpolatedJson,
  },
  'no-manual-semaphore-permits': {
    level: 'off',
    note: 'Enabled for source below; a test may take a permit by hand to hold a semaphore while it checks a waiter.',
    rule: noManualSemaphorePermits,
  },
  'no-module-scope-failure': {
    level: 'error',
    rule: noModuleScopeFailure,
  },
  'no-module-scope-run': {
    level: 'off',
    note: 'Enabled for tests below; an entry point or a configuration module runs its effect as it loads.',
    rule: noModuleScopeRun,
  },
  'no-number-constructor': {
    level: 'error',
    rule: noNumberConstructor,
  },
  'no-option-iteration': {
    level: 'error',
    rule: noOptionIteration,
  },
  'no-raw-child-process-spawn': {
    level: 'error',
    rule: noRawChildProcessSpawn,
  },
  'no-raw-git-command': {
    level: 'error',
    rule: noRawGitCommand,
  },
  'no-sensitive-log-annotations': {
    level: 'error',
    rule: noSensitiveLogAnnotations,
  },
  'no-service-constructor-imports': {
    level: 'error',
    rule: noServiceConstructorImports,
  },
  'no-silent-command-failure': {
    level: 'off',
    note: 'A package enables it where its rule applies: an application that runs as a Worker.',
    rule: noSilentCommandFailure,
  },
  'no-sql-transaction': {
    level: 'off',
    note: "Enabled for source below; the tests' SQLite stand-in for the database implements `atomically` with a transaction.",
    rule: noSqlTransaction,
  },
  'no-stale-file-system-stand-in': {
    level: 'error',
    rule: noStaleFileSystemStandIn,
  },
  'no-stringified-thrown-value': {
    level: 'error',
    rule: noStringifiedThrownValue,
  },
  'no-struct-assign-extra-argument': {
    level: 'error',
    rule: noStructAssignExtraArgument,
  },
  'no-unchecked-dynamic-regexp': {
    level: 'off',
    note: 'Enabled for source below; a test builds a pattern from its own data, and a bad one fails the test, not a user.',
    rule: noUncheckedDynamicRegexp,
  },
  'no-unchecked-number-text': {
    level: 'error',
    rule: noUncheckedNumberText,
  },
  'no-unit-named-span-constant': {
    level: 'error',
    rule: noUnitNamedSpanConstant,
  },
  'no-unknown-system-error-tag': {
    level: 'error',
    rule: noUnknownSystemErrorTag,
  },
  'no-unsafe-effect-apis': {
    level: [
      'error',
      {
        allow: ['ByteSize.toNumberUnsafe'],
      },
    ],
    note: 'A byte size becomes a number of bytes for an API that takes one (`house/no-byte-arithmetic`); the conversion throws only above `Number.MAX_SAFE_INTEGER` bytes (8 PiB), which a size constant or a size bounded with `ByteSize.min` never reaches. A size read from outside goes through `ByteSize.toNumber`, an `Option`.',
    rule: noUnsafeEffectApis,
  },
  'no-untyped-folder-walk': {
    level: 'error',
    rule: noUntypedFolderWalk,
  },
  'no-untyped-option-none-fallback': {
    level: 'error',
    rule: noUntypedOptionNoneFallback,
  },
  'no-url-constructor': {
    level: 'error',
    rule: noUrlConstructor,
  },
  'no-wall-clock-elapsed': {
    level: 'error',
    rule: noWallClockElapsed,
  },
};
