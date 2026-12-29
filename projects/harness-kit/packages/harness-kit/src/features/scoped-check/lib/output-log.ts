import { Effect, Option } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { agentStateName, stateName } from '#src/features/session/model/state-name.ts';

/**
 * The file of the session state that keeps the full output of a check's last failing run.
 */
export interface OutputLog {
  /**
   * Its path, which a message names.
   */
  readonly log: string;
  /**
   * Its name in the session state.
   */
  readonly logName: string;
}

/**
 * The output log of the check of the given Policy for the stopping agent: one per agent, since subagents may stop at
 * the same time.
 */
export const outputLog = Effect.fnUntraced(function* (id: PolicyId, input: StopInput) {
  const sessionState = yield* SessionState;
  const folder = yield* sessionState.folder(input);
  const logName = `stop-output/${agentStateName(stateName(id), input.agentId)}.log`;

  const log: OutputLog = {
    log: `${folder}/${logName}`,
    logName,
  };

  return log;
});

/**
 * Keeps a check's full output in its log while the check fails, and removes the log once it passes, which gives none.
 */
export const keepOutput = Effect.fnUntraced(function* (input: StopInput, { logName }: OutputLog, failed: Option.Option<string>) {
  const sessionState = yield* SessionState;

  if (Option.isNone(failed)) {
    return yield* sessionState.remove(input, logName);
  }

  return yield* sessionState.write(input, logName, failed.value);
});
