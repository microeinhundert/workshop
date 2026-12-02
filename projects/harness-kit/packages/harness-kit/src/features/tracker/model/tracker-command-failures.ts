import { Schema } from 'effect';

import { CommandFailed } from '#src/shared/model/command-failures.ts';
import { type ExternalFailure, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';

/**
 * Whether a tracker call failed on this machine (a missing tool or credentials) rather than at the tracker.
 */
const isSetupFailure = Schema.is(ExternalSetupFailed);

/**
 * The exit code of a failed tracker call, as the scripts `harness-kit tracker` replaces exit: 2 for a failure on this
 * machine, 1 for anything the tracker refused or left unclear.
 */
const exitCodeOf = (failure: ExternalFailure) => {
  if (isSetupFailure(failure)) {
    return 2;
  }

  return 1;
};

/**
 * The failure of a `harness-kit tracker` command whose tracker call failed: the call's own message, which names the
 * tracker, the operation and its reason, followed by what the agent should do about it.
 */
export const trackerCallFailed = (failure: ExternalFailure, fix: string) => {
  return CommandFailed.make({
    exitCode: exitCodeOf(failure),
    message: `${failure.message}\n${fix}`,
  });
};

/**
 * The failure of a `harness-kit tracker` command used wrongly, found before the tracker is asked anything: it ends with
 * 2, as a usage error does.
 */
export const trackerUsageRefused = (message: string) => {
  return CommandFailed.make({
    exitCode: 2,
    message,
  });
};
