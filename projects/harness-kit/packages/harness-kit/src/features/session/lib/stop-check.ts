import { Array, Effect, FileSystem, Option, Struct } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema, type Facts } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { runningBackgroundAgents } from '#src/features/session/model/background-agents.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * What a stop check objects to: the `reason` and the `fix` the agent reads, and the `state` it objects to, as text that
 * changes whenever the state does (a branch's head, its changed files, a lint report). The check blocks once per state.
 */
export interface Objection {
  readonly facts?: Facts;
  readonly fix: string;
  readonly ownFix?: boolean;
  readonly reason: string;
  readonly state: string;
}

/**
 * A stop check: the Policy it is the `run` of, by `id`, and `judge`, which looks at the session's Touches (never empty)
 * and the stop, and answers what it objects to, if anything.
 */
export interface StopCheck<Failure, Requirements> {
  readonly id: PolicyId;
  readonly judge: (touches: readonly [Touch, ...Touch[]], input: StopInput) => Effect.Effect<Option.Option<Objection>, Failure, Requirements>;
}

/**
 * A stop of the main agent or of a subagent.
 */
export type StopInput = Extract<
  HookInput,
  {
    readonly _tag: 'Stop' | 'SubagentStop';
  }
>;

/**
 * A stop check's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The folder of the session state that holds each stop check's marker: the fingerprint of the state it last blocked on.
 */
const MARKERS = 'stop';

/**
 * The background agents of the stop's transcript that still run; a transcript that cannot be read shows none, so the
 * check runs.
 */
const runningAgents = Effect.fnUntraced(function* (input: StopInput) {
  const fileSystem = yield* FileSystem.FileSystem;

  const transcript = yield* fileSystem.readFileString(input.transcriptPath).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );

  return runningBackgroundAgents(transcript);
});

/**
 * The name of a stop check's marker in the session state.
 */
const markerOf = (id: PolicyId) => {
  return `${MARKERS}/${stateName(id)}`;
};

/**
 * Blocks the stop on an objection unless the check's marker already holds the objected state's fingerprint, and records
 * it, so the same state blocks once.
 */
const blockOnce = Effect.fnUntraced(function* (id: PolicyId, input: StopInput, objection: Objection) {
  const sessionState = yield* SessionState;
  const fingerprint = yield* sessionState.fingerprint(objection.state);
  const blocked = yield* sessionState.read(input, markerOf(id));

  if (Option.contains(blocked, fingerprint)) {
    return ALLOW;
  }

  yield* sessionState.write(input, markerOf(id), fingerprint);

  return DecisionSchema.cases.BlockStop.make({
    ...Struct.pick(objection, ['facts', 'ownFix']),
    fix: objection.fix,
    reason: objection.reason,
  });
});

/**
 * Answers a stop check's judgement: an objection blocks once per state; no objection allows and forgets the marker, so
 * the state it blocked on blocks again should it come back.
 */
const answerJudgement = Effect.fnUntraced(function* (id: PolicyId, input: StopInput, objection: Option.Option<Objection>) {
  if (Option.isSome(objection)) {
    return yield* blockOnce(id, input, objection.value);
  }

  const sessionState = yield* SessionState;
  yield* sessionState.remove(input, markerOf(id));

  return ALLOW;
});

/**
 * Judges one stop, after the guards every stop check shares.
 */
const judgeStop = Effect.fnUntraced(function* <Failure, Requirements>(check: StopCheck<Failure, Requirements>, input: StopInput) {
  const touches = yield* sessionTouches(input);

  if (!Array.isReadonlyArrayNonEmpty(touches)) {
    return ALLOW;
  }

  const running = yield* runningAgents(input);

  if (Array.isReadonlyArrayNonEmpty(running)) {
    return ALLOW;
  }

  const objection = yield* check.judge(touches, input);

  return yield* answerJudgement(check.id, input, objection);
});

/**
 * The `run` of a stop check's Policy (events `Stop`, `SubagentStop`), from what it judges. It keeps the reference
 * harness's stop contract:
 *
 * - **It judges only what the session touched**: a session with no Touch is never blocked, and its check never runs.
 * - **It waits for running background subagents**: while the transcript shows one launched and not finished, it allows
 *   the stop without judging, and judges again at the next stop.
 * - **It blocks once per state**: it stores the fingerprint of the state it blocked on, as its own marker in the session
 *   state, and does not block again until the state changes. It never reads `stop_hook_active`, which every Stop hook
 *   shares: after another check's block this one still blocks, and after its own it does not.
 *
 * Every other event is allowed. A marker that is a symbolic link or owned by another user fails the check with
 * `StateEntryRefused`, which its fail mode answers.
 */
export const stopCheck = <Failure, Requirements>(check: StopCheck<Failure, Requirements>) => {
  return (input: HookInput) => {
    return Option.match(Option.liftPredicate(input, HookInputSchema.isAnyOf(['Stop', 'SubagentStop'])), {
      onNone: () => {
        return Effect.succeed<Decision>(ALLOW);
      },
      onSome: (stop) => {
        return judgeStop(check, stop);
      },
    });
  };
};
