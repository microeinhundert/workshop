import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Match, Option, pipe, Schema, Struct } from 'effect';

import { transcriptText } from '#src/features/hook/lib/call-transcript.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema, type Facts } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sessionTouches, subagentTouches } from '#src/features/session/lib/touches.ts';
import { type AgentId, runningBackgroundAgents } from '#src/features/session/model/background-agents.ts';
import { agentStateName, stateName } from '#src/features/session/model/state-name.ts';
import { blockAnswer, MAX_BLOCKS } from '#src/features/session/model/stop-blocks.ts';
import type { StopWhen } from '#src/features/session/model/stop-when.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * What a stop check objects to. The check blocks once per state.
 */
export interface Objection {
  readonly facts?: Facts;
  /**
   * The fix the agent reads.
   */
  readonly fix: string;
  readonly ownFix?: boolean;
  /**
   * The reason the agent reads.
   */
  readonly reason: string;
  /**
   * The state it objects to, as text that changes whenever the
   * state does (a branch's head, its changed files, a lint report).
   */
  readonly state: string;
}

/**
 * A stop check: the Policy it is the run of and what it objects to, if anything.
 */
export interface StopCheck<Failure, Requirements> {
  /**
   * The Policy it is the `run` of.
   */
  readonly id: PolicyId;
  /**
   * Looks at the session's Touches (never empty) and the stop, and answers what it objects to, if anything.
   */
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
 * The transcript of the agent that stops: a subagent's own, since
 * `transcript_path` is its session's, and none where Claude Code names none.
 */
export const stoppingTranscript = Match.type<StopInput>().pipe(
  Match.tag('Stop', ({ transcriptPath }) => {
    return Option.some(transcriptPath);
  }),
  Match.tag('SubagentStop', ({ agentTranscriptPath }) => {
    return agentTranscriptPath;
  }),
  Match.exhaustive,
);

/**
 * The background agents of the stopping agent's transcript that still run; a transcript that cannot be read shows none,
 * so the check runs. The stop checks of one hook call share one read of the transcript (`transcriptText`). A session's
 * transcript would show a subagent that ran in the background still running at its own stop.
 */
const runningAgents = Effect.fnUntraced(function* (input: StopInput) {
  const transcript = yield* pipe(stoppingTranscript(input), Option.map(transcriptText), Effect.transposeOption, Effect.map(Option.flatten));

  return Option.match(transcript, {
    onNone: Array.empty<AgentId>,
    onSome: runningBackgroundAgents,
  });
});

/**
 * The name of a stop check's marker of the stopping agent in the session state: one for
 * the main agent and one per subagent (`agent_id`), since a subagent's stop carries its
 * session's id, and what one agent was blocked for must still block another.
 */
const markerOf = (id: PolicyId, input: StopInput) => {
  return `${MARKERS}/${agentStateName(stateName(id), input.agentId)}`;
};

/**
 * The name of the session state entry that counts a stop check's blocks of the stopping agent since the check last
 * passed, beside the agent's marker: the blocks of different agents must not add up.
 */
const blocksOf = (id: PolicyId, input: StopInput) => {
  return `${markerOf(id, input)}.blocks`;
};

/**
 * Reads the count of blocks its own entry records.
 */
const decodeBlocks = Schema.decodeOption(DigitsNumberSchema);

/**
 * How many times the check blocked the stopping agent since it last passed.
 */
const blocksSincePass = Effect.fnUntraced(function* (id: PolicyId, input: StopInput) {
  const sessionState = yield* SessionState;
  const count = yield* sessionState.read(input, blocksOf(id, input));

  return pipe(count, Option.flatMap(decodeBlocks), Option.getOrElse(Function.constant(0)));
});

/**
 * The note a check that gave up leaves the user, in place of a block.
 */
const givenUp = (id: PolicyId, objection: Objection) => {
  return DecisionSchema.cases.Context.make({
    text: `The stop check ${id} blocked the stop ${MAX_BLOCKS} times in a row and still objects, so it lets the session stop: ${objection.reason} It blocks again once it has passed; until then CI is where it runs.`,
  });
};

/**
 * What an objection to a new state answers after the given
 * number of blocks since the check last passed (`blockAnswer`).
 */
const countedBlock = (id: PolicyId, objection: Objection, blocks: number) => {
  return Match.value(blockAnswer(blocks)).pipe(
    Match.withReturnType<Decision>(),
    Match.when('blocks', () => {
      return DecisionSchema.cases.BlockStop.make({
        ...Struct.pick(objection, ['facts', 'ownFix']),
        fix: objection.fix,
        reason: objection.reason,
      });
    }),
    Match.when('gives-up', () => {
      return givenUp(id, objection);
    }),
    Match.when('lets-go', Function.constant(ALLOW)),
    Match.exhaustive,
  );
};

/**
 * Blocks the stop on an objection unless the check's marker already holds the objected state's fingerprint, and records
 * it, so the same state blocks once. After {@link MAX_BLOCKS} blocks since the check last passed, a new state no longer
 * blocks: the check says once that it gave up, and stays quiet until it passes.
 */
const blockOnce = Effect.fnUntraced(function* (id: PolicyId, input: StopInput, objection: Objection) {
  const sessionState = yield* SessionState;
  const fingerprint = yield* sessionState.fingerprint(objection.state);
  const blocked = yield* sessionState.read(input, markerOf(id, input));

  if (Option.contains(blocked, fingerprint)) {
    return ALLOW;
  }

  const blocks = yield* blocksSincePass(id, input);
  yield* sessionState.write(input, markerOf(id, input), fingerprint);
  yield* sessionState.write(input, blocksOf(id, input), `${blocks + 1}`);

  return countedBlock(id, objection, blocks);
});

/**
 * Answers a stop check's judgement: an objection blocks once per state, at most {@link MAX_BLOCKS} times in a row; no
 * objection allows and forgets the marker and the count, so the state it blocked on blocks again should it come back.
 */
const answerJudgement = Effect.fnUntraced(function* (id: PolicyId, input: StopInput, objection: Option.Option<Objection>) {
  if (Option.isSome(objection)) {
    return yield* blockOnce(id, input, objection.value);
  }

  const sessionState = yield* SessionState;
  yield* sessionState.remove(input, markerOf(id, input));
  yield* sessionState.remove(input, blocksOf(id, input));

  return ALLOW;
});

/**
 * When a stop check that may also run in a session with no Touch does run.
 */
interface StopScope<Failure, Requirements> {
  /**
   * Answers whether the working copy has a change the check cares about.
   */
  readonly changed: (input: StopInput) => Effect.Effect<boolean, Failure, Requirements>;
  /**
   * When the check runs: `touched`, only with a Touch; `changed`, also when its `changed` answers that the working copy
   * has a change the check cares about; `always`, at every stop.
   */
  readonly when: StopWhen;
}

/**
 * A stop check that may also run in a session with no Touch: like a
 * {@link StopCheck}, but it judges the session's Touches, which may be none.
 */
interface ScopedStopCheck<Failure, Requirements, ChangedFailure = Failure, ChangedRequirements = Requirements> extends StopScope<ChangedFailure, ChangedRequirements> {
  readonly id: PolicyId;
  /**
   * Judges the session's Touches, which may be none, and the stop.
   */
  readonly judge: (touches: readonly Touch[], input: StopInput) => Effect.Effect<Option.Option<Objection>, Failure, Requirements>;
}

/**
 * A scoped stop check that answers a stop itself, since it remembers
 * more of what it judged than the one state it blocked on.
 */
interface ScopedStopAnswer<Failure, Requirements, ChangedFailure, ChangedRequirements> extends StopScope<ChangedFailure, ChangedRequirements> {
  /**
   * Answers the stop of a session that the check judges.
   */
  readonly answer: (touches: readonly Touch[], input: StopInput) => Effect.Effect<Decision, Failure, Requirements>;
}

/**
 * What judging one stop takes.
 */
interface Judged<Failure, Requirements, AdmitFailure, AdmitRequirements> {
  /**
   * Whether the check runs for the session's Touches.
   */
  readonly admits: (touches: readonly Touch[], input: StopInput) => Effect.Effect<boolean, AdmitFailure, AdmitRequirements>;
  /**
   * What the check answers once the guards let it judge.
   */
  readonly answer: (touches: readonly Touch[], input: StopInput) => Effect.Effect<Decision, Failure, Requirements>;
}

/**
 * The Touches the stopping agent is judged by: the session's for the
 * main agent, which answers for its subagents too, and a subagent's own.
 */
const stoppingTouches = Match.type<StopInput>().pipe(Match.tag('Stop', sessionTouches), Match.tag('SubagentStop', subagentTouches), Match.exhaustive);

/**
 * What a held subagent is told beside the objection. The one that started it gets
 * the last report alone, which would else speak of the fix and not of the work.
 */
const REPORT_AGAIN = 'Once this is cleared, give your whole report again: whoever started you reads only the last one.';

/**
 * The answer to the stopping agent: a subagent that is held is asked for its report again ({@link REPORT_AGAIN}), in
 * the reason, which no `hint` of the Policy's entry replaces.
 */
const answerTo = (input: StopInput, decision: Decision): Decision => {
  if (HookInputSchema.guards.Stop(input) || !DecisionSchema.guards.BlockStop(decision)) {
    return decision;
  }

  return DecisionSchema.cases.BlockStop.make({
    ...decision,
    reason: `${decision.reason}\n\n${REPORT_AGAIN}`,
  });
};

/**
 * Judges one stop, after the guards every stop check shares.
 */
const judgeStop = Effect.fnUntraced(function* <Failure, Requirements, AdmitFailure, AdmitRequirements>(judged: Judged<Failure, Requirements, AdmitFailure, AdmitRequirements>, input: StopInput) {
  const touches = yield* stoppingTouches(input);

  if (!(yield* judged.admits(touches, input))) {
    return ALLOW;
  }

  const running = yield* runningAgents(input);

  if (Array.isReadonlyArrayNonEmpty(running)) {
    return ALLOW;
  }

  const decision = yield* judged.answer(touches, input);

  return answerTo(input, decision);
});

/**
 * The answer of a check that judges a stop with an objection or none: it blocks once per state (`answerJudgement`).
 */
const oncePerState = <Failure, Requirements>(check: Pick<ScopedStopCheck<Failure, Requirements>, 'id' | 'judge'>) => {
  return (touches: readonly Touch[], input: StopInput) => {
    return Effect.flatMap(check.judge(touches, input), (objection) => {
      return answerJudgement(check.id, input, objection);
    });
  };
};

/**
 * Whether a Touch of the stopping agent makes a scoped check run, which judges one working copy: any Touch of the
 * session for the main agent, and for a subagent one in the working copy it ends in, where it is judged.
 */
const isTouched = Effect.fnUntraced(function* (touches: readonly Touch[], input: StopInput) {
  if (HookInputSchema.guards.Stop(input) || !Array.isReadonlyArrayNonEmpty(touches)) {
    return Array.isReadonlyArrayNonEmpty(touches);
  }

  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(input.cwd);

  return Option.exists(checkout, ({ root }) => {
    return Array.some(touches, (touch) => {
      return touch.root === root;
    });
  });
});

/**
 * Whether a scoped check runs for the stopping agent's Touches, by its `when`.
 */
const scopedAdmits = <Failure, Requirements>(check: StopScope<Failure, Requirements>) => {
  return Effect.fnUntraced(function* (touches: readonly Touch[], input: StopInput) {
    if (yield* isTouched(touches, input)) {
      return true;
    }

    return yield* Match.value(check.when).pipe(
      Match.when('always', () => {
        return Effect.succeed(true);
      }),
      Match.when('changed', () => {
        return check.changed(input);
      }),
      Match.when('touched', () => {
        return Effect.succeed(false);
      }),
      Match.exhaustive,
    );
  });
};

/**
 * The answer of a stop check that judges only a session with a Touch: it runs for one, and objects to nothing without.
 */
const touchedOnly = <Failure, Requirements>(check: StopCheck<Failure, Requirements>) => {
  return {
    admits: (touches: readonly Touch[]) => {
      return Effect.succeed(Array.isReadonlyArrayNonEmpty(touches));
    },
    answer: oncePerState({
      id: check.id,
      judge: (touches, input) => {
        if (!Array.isReadonlyArrayNonEmpty(touches)) {
          return Effect.succeedNone;
        }

        return check.judge(touches, input);
      },
    }),
  };
};

/**
 * A Policy's `run` for stops: it hands a `Stop` or `SubagentStop` to `judge` and allows every other event.
 */
const onStop = <Failure, Requirements>(judge: (stop: StopInput) => Effect.Effect<Decision, Failure, Requirements>) => {
  return (input: HookInput): Effect.Effect<Decision, Failure, Requirements> => {
    return Option.match(Option.liftPredicate(input, HookInputSchema.isAnyOf(['Stop', 'SubagentStop'])), {
      onNone: () => {
        return Effect.succeed<Decision>(ALLOW);
      },
      onSome: judge,
    });
  };
};

/**
 * The `run` of a stop check's Policy (events `Stop`, `SubagentStop`),
 * from what it judges. It keeps the reference harness's stop contract:
 *
 * - **It judges only what the session touched**: a session with no Touch is never blocked, and its check never runs.
 * - **It waits for running background subagents**: while the transcript shows one launched and not finished, it allows
 *   the stop without judging, and judges again at the next stop.
 * - **It blocks once per state**: it stores the fingerprint of the state it blocked on, as its own marker in the
 *   session state, and does not block again until the state changes. It never reads `stop_hook_active`, which every
 *   Stop hook shares: after another check's block this one still blocks, and after its own it does not.
 * - **It gives up after three blocks in a row**: a fourth state it objects to lets the
 *   session stop with a note for the user, and it does not block again until it passes.
 *
 * Every other event is allowed. A marker that is a symbolic link or owned by another
 * user fails the check with `StateEntryRefused`, which its fail mode answers.
 */
export const stopCheck = <Failure, Requirements>(check: StopCheck<Failure, Requirements>) => {
  return onStop((stop) => {
    return judgeStop(touchedOnly(check), stop);
  });
};

/**
 * The `run` of the Policy of a scoped stop check that answers a stop itself: `when` says whether
 * it runs in a session with no Touch, and it waits for running background subagents as every
 * stop check does. How often it blocks, and for what, is its own to remember (`blockAnswer`).
 */
export const scopedStopAnswer = <Failure, Requirements, ChangedFailure, ChangedRequirements>(check: ScopedStopAnswer<Failure, Requirements, ChangedFailure, ChangedRequirements>) => {
  return onStop((stop) => {
    return judgeStop(
      {
        admits: scopedAdmits(check),
        answer: check.answer,
      },
      stop,
    );
  });
};

/**
 * The `run` of a scoped stop check's Policy: a {@link stopCheck} whose `when` may run it in a session with no Touch.
 * The other guards hold: it waits for running background subagents and blocks once per state.
 */
export const scopedStopCheck = <Failure, Requirements, ChangedFailure, ChangedRequirements>(check: ScopedStopCheck<Failure, Requirements, ChangedFailure, ChangedRequirements>) => {
  return scopedStopAnswer({
    answer: oncePerState(check),
    changed: check.changed,
    when: check.when,
  });
};
