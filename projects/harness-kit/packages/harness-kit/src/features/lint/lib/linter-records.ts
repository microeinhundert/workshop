import { Array, Effect, Option } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { decodeLinterRecord, encodeLinterRecord, type LinterRecord } from '#src/features/lint/model/linter-record.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';

/**
 * The folder of the session state that holds what is remembered of each linter, one entry each.
 */
const LINTERS = 'linters';

/**
 * Whose linters are remembered: the Policy's of the given id, in the folder it works in, for the agent that stops.
 */
export interface LinterOwner {
  readonly id: PolicyId;
  readonly input: StopInput;
  readonly root: string;
}

/**
 * The entry of a linter, one per agent that stops: a linter whose command or globs were changed is another one, which
 * nothing is remembered of, and what a subagent was blocked for must still block the main agent.
 */
const recordName = ({ id, input, root }: LinterOwner, { globs, run }: Linter) => {
  return SessionState.use((sessionState) => {
    return sessionState.keyed(LINTERS, Array.join([id, root, Array.join(run, '\u0000'), Array.join(globs, '\u0000'), ...Option.toArray(input.agentId)], '\n'));
  });
};

/**
 * What the session remembers of a linter.
 */
export const readLinterRecord = Effect.fnUntraced(function* (owner: LinterOwner, linter: Linter) {
  const sessionState = yield* SessionState;
  const name = yield* recordName(owner, linter);
  const text = yield* sessionState.read(owner.input, name);

  return Option.flatMap(text, decodeLinterRecord);
});

/**
 * Remembers the given record of a linter, or nothing of it any more.
 */
export const writeLinterRecord = Effect.fnUntraced(function* (owner: LinterOwner, linter: Linter, record: Option.Option<LinterRecord>) {
  const sessionState = yield* SessionState;
  const name = yield* recordName(owner, linter);

  if (Option.isNone(record)) {
    return yield* sessionState.remove(owner.input, name);
  }

  const text = yield* encodeLinterRecord(record.value);

  return yield* sessionState.write(owner.input, name, text);
});
