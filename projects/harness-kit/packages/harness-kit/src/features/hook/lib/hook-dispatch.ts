import { causeProblem } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Match, MutableHashMap, MutableHashSet, Option, PlatformError, Predicate, Ref } from 'effect';

import { AgentNotes } from '#src/features/hook/model/agent-notes.ts';
import { CallTranscripts } from '#src/features/hook/model/call-transcripts.ts';
import type { HookEvent, HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { appliesTo, type Policy, type PolicyId } from '#src/features/hook/model/policy.ts';
import { mergeDecisions, paragraphs, type Verdict } from '#src/features/hook/model/verdict.ts';
import { shownLines } from '#src/shared/model/printed-text.ts';

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The step that lets a closed Policy through when it may decide without deciding.
 */
const OPEN_FIX = 'if the Policy may let calls through without deciding, give it the fail mode `open` in the harness configuration.';

/**
 * The step that clears a closed Policy whose cause can pass: a
 * timeout, a failure of its own, a transient file system reason.
 */
const TRANSIENT_FIX = `Retry the call once what the Policy needs is back; ${OPEN_FIX}`;

/**
 * The step for a closed Policy whose cause stays (a defect, a file system
 * reason such as a folder where a file is meant): a retry meets it again.
 */
const PERMANENT_FIX = `A retry meets the same problem: fix what it names (the Policy, or the path or input it was given); ${OPEN_FIX}`;

/**
 * The reasons of a file system failure that can pass by themselves: another call is using
 * the file, or the operation ran out of time or was cut short. Every other reason (a missing
 * file, a permission, a folder where a file is meant) stays until something changes.
 */
const TRANSIENT_REASONS: readonly PlatformError.SystemErrorTag[] = ['Busy', 'TimedOut', 'UnexpectedEof', 'WouldBlock'];

/**
 * Whether a typed failure of a Policy can pass on a retry: a file system failure passes when its reason is a transient
 * one, any other failure (the Policy's own, such as an unreachable forge) is taken to.
 */
const canPassOnRetry = (error: Error): boolean => {
  if (!PlatformError.isPlatformError(error)) {
    return true;
  }

  return Array.some(TRANSIENT_REASONS, (tag) => {
    return Predicate.isTagged(error.reason, tag);
  });
};

/**
 * The step that clears a payload the hook could not read.
 */
const UNREAD_FIX = 'Retry the call; if it keeps failing, update harness-kit to a version that reads the payloads of this Claude Code version.';

/**
 * What a Policy's fail mode answers in place of the Decision it could not make, for the
 * given problem: `open` allows and logs `policy_failed_open` with the Policy and the
 * problem (the error, the defect or the timeout), and `closed` answers the given refusal.
 */
const failModeDecision = (policy: Pick<Policy, 'failMode' | 'id'>, problem: string, refusal: Decision): Effect.Effect<Decision> => {
  return Match.value(policy.failMode).pipe(
    Match.when('open', () => {
      return Effect.logWarning('policy_failed_open').pipe(
        Effect.annotateLogs({
          policy: policy.id,
          problem,
        }),
        Effect.as(ALLOW),
      );
    }),
    Match.when('closed', () => {
      return Effect.succeed(refusal);
    }),
    Match.exhaustive,
  );
};

/**
 * What a Policy that could not decide answers, by its fail mode, for the given problem; `passes` says whether the cause
 * can pass on a retry, which the refusal of a closed Policy advises only then.
 */
const undecided = (policy: Pick<Policy, 'failMode' | 'id'>, problem: string, passes: boolean) => {
  return failModeDecision(
    policy,
    problem,
    DecisionSchema.cases.Deny.make({
      fix: passes ? TRANSIENT_FIX : PERMANENT_FIX,
      reason: `Policy ${policy.id} could not decide (${shownLines(problem)}) and fails closed.`,
    }),
  );
};

/**
 * What a Policy answers for a call of the given event whose payload the hook could not read, by its fail mode.
 */
const unread = (policy: Pick<Policy, 'failMode' | 'id'>, event: HookEvent, problem: string) => {
  const unreadProblem = `the hook could not read its ${event} payload (${problem})`;

  return failModeDecision(
    policy,
    unreadProblem,
    DecisionSchema.cases.Deny.make({
      fix: UNREAD_FIX,
      reason: `The hook could not read its ${event} payload (${shownLines(problem)}), and Policy ${policy.id} fails closed.`,
    }),
  );
};

/**
 * The Policies of a hook call that are running, and those that ran longer than their timeout and are done: a Policy
 * that holds the event loop makes the timers of every other Policy fire late, so the one whose timer fires first is not
 * always the one that was slow, and the slow one may have returned before any timer fired.
 */
interface Running {
  readonly overran: MutableHashSet.MutableHashSet<PolicyId>;
  readonly running: MutableHashSet.MutableHashSet<PolicyId>;
}

/**
 * What a timeout says about the Policies running when it fired or that overran their timeouts: nothing when the
 * timed-out Policy is the only one, else their names, since any of them may be the one that held the event loop.
 */
const stillRunning = ({ overran, running }: Running, policy: Pick<Policy, 'id'>) => {
  const names = Array.dedupe([...running, ...overran]);

  if (
    Array.every(names, (name) => {
      return name === policy.id;
    })
  ) {
    return '';
  }

  return `; these Policies were running or had overrun their timeouts then, and one that holds the event loop makes the others time out: ${Array.join(names, ', ')}`;
};

/**
 * Runs the Policy and notes it as running meanwhile; a run that took longer than the Policy's timeout is noted as
 * overrun (it held the event loop), which outlives its end.
 */
const tracked = <Requirements>(policy: Policy<Requirements>, input: HookInput, state: Running) => {
  return Effect.suspend(() => {
    MutableHashSet.add(state.running, policy.id);

    return policy.run(input);
  }).pipe(
    Effect.timed,
    Effect.map(([elapsed, decision]) => {
      if (Duration.isGreaterThan(elapsed, policy.timeout)) {
        MutableHashSet.add(state.overran, policy.id);
      }

      return decision;
    }),
  );
};

/**
 * Runs one Policy on the call under its timeout; a failure, a defect or a timeout gives the Decision
 * of its fail mode. An interruption is not a Policy's failure: it stops the whole hook call, which
 * then fails closed. A timeout names the Policies running with it or overrun (`running`).
 */
const decide = <Requirements>(policy: Policy<Requirements>, input: HookInput, running: Running) => {
  return tracked(policy, input, running).pipe(
    Effect.timeoutOrElse({
      duration: policy.timeout,
      orElse: () => {
        return undecided(policy, `it did not decide within ${Duration.format(policy.timeout)}${stillRunning(running, policy)}`, true);
      },
    }),
    Effect.ensuring(
      Effect.sync(() => {
        MutableHashSet.remove(running.running, policy.id);
      }),
    ),
    Effect.catch((error) => {
      return undecided(policy, causeProblem(error), canPassOnRetry(error));
    }),
    Effect.catchDefect((defect) => {
      // Only a file system failure of a transient reason, which a helper such as `absentWhenUnreadable` turns into a
      // defect, can pass on a retry; any other defect stays until the code or the setup changes.
      return undecided(policy, causeProblem(defect), PlatformError.isPlatformError(defect) && canPassOnRetry(defect));
    }),
  );
};

/**
 * Logs why what a Policy does after the Verdict did not finish.
 */
const afterVerdictFailed = (policy: Pick<Policy, 'id'>, problem: string) => {
  return Effect.logWarning('policy_after_verdict_failed').pipe(
    Effect.annotateLogs({
      policy: policy.id,
      problem,
    }),
  );
};

/**
 * Runs what a Policy does after the Verdict, if anything, under its
 * timeout; a failure, a defect or a timeout is logged and changes nothing.
 */
const settle = <Requirements>(policy: Policy<Requirements>, input: HookInput, verdict: Verdict) => {
  const { afterVerdict } = policy;

  if (Predicate.isUndefined(afterVerdict)) {
    return Effect.void;
  }

  return Effect.suspend(() => {
    return afterVerdict(input, verdict);
  }).pipe(
    Effect.timeoutOrElse({
      duration: policy.timeout,
      orElse: () => {
        return afterVerdictFailed(policy, `it did not finish within ${Duration.format(policy.timeout)}`);
      },
    }),
    Effect.catch((error) => {
      return afterVerdictFailed(policy, causeProblem(error));
    }),
    Effect.catchDefect((defect) => {
      return afterVerdictFailed(policy, causeProblem(defect));
    }),
  );
};

/**
 * What one Policy tells the agent after the Verdict ({@link settle},
 * `tellAgent`), up to where a failure or its timeout ended it.
 */
const settledNotes = Effect.fnUntraced(function* <Requirements>(policy: Policy<Requirements>, input: HookInput, verdict: Verdict) {
  const notes = yield* Ref.make<readonly string[]>([]);

  yield* settle(policy, input, verdict).pipe(Effect.provideService(AgentNotes, Option.some(notes)));

  return yield* Ref.get(notes);
});

/**
 * What one Policy decided for a hook call, and how long it took.
 */
export interface PolicyOutcome {
  readonly decision: Decision;
  readonly duration: Duration.Duration;
  readonly policy: PolicyId;
}

/**
 * Logs what one Policy decided and how long it took, at the debug level, which only the debug log shows.
 */
const logOutcome = (policy: PolicyId, decision: Decision, duration: Duration.Duration) => {
  return Effect.logDebug('policy_decided').pipe(
    Effect.annotateLogs({
      decision: decision._tag,
      duration_ms: Duration.toMillis(duration),
      policy,
    }),
  );
};

/**
 * Runs every Policy that applies to a hook call concurrently, each under its own timeout, and
 * gives what each decided and how long it took, in the order the Policies are given. Nothing runs
 * after the Verdict. The Policies of the call share each read of a transcript (`CallTranscripts`).
 */
export const decideEach = Effect.fn('decideEach')(function* <Requirements>(policies: readonly Policy<Requirements>[], input: HookInput) {
  const running: Running = {
    overran: MutableHashSet.empty(),
    running: MutableHashSet.empty(),
  };

  return yield* Effect.forEach(
    Array.filter(policies, (policy) => {
      return appliesTo(policy, input);
    }),
    (policy) => {
      return Effect.flatMap(Effect.timed(decide(policy, input, running)), ([duration, decision]) => {
        const outcome: PolicyOutcome = {
          decision,
          duration,
          policy: policy.id,
        };

        return Effect.as(logOutcome(policy.id, decision, duration), outcome);
      });
    },
    {
      concurrency: 'unbounded',
    },
  ).pipe(Effect.provideService(CallTranscripts, Option.some(MutableHashMap.empty())));
});

/**
 * Answers a hook call: runs every Policy that applies to it concurrently, each under its own timeout, and merges their
 * Decisions in the order the Policies are given, so the first deny is that of the first Policy listed. Then each Policy
 * that acts after the Verdict (`afterVerdict`) gets it, concurrently, before the call is answered; what these tell the
 * agent (`tellAgent`) joins the context, in the order the Policies are given, and changes nothing else of the Verdict.
 */
export const dispatchHook = Effect.fn('dispatchHook')(function* <Requirements>(policies: readonly Policy<Requirements>[], input: HookInput) {
  const applying = Array.filter(policies, (policy) => {
    return appliesTo(policy, input);
  });

  const outcomes = yield* decideEach(applying, input);

  const verdict = mergeDecisions(
    Array.map(outcomes, ({ decision }) => {
      return decision;
    }),
  );

  const notes = yield* Effect.forEach(
    applying,
    (policy) => {
      return settledNotes(policy, input, verdict);
    },
    {
      concurrency: 'unbounded',
    },
  );

  const answer: Verdict = {
    ...verdict,
    context: paragraphs([...Option.toArray(verdict.context), ...Array.flatten(notes)]),
  };

  return answer;
});

/**
 * Answers a call of the given event whose payload the hook could not read, with the given problem: no Policy runs,
 * since none can read the call, but every closed Policy of the event denies, so a degraded dispatcher stays as strict
 * as its strictest Policies, while the open ones let the call through.
 */
export const dispatchUnreadHook = Effect.fn('dispatchUnreadHook')(function* (policies: readonly Pick<Policy<unknown>, 'events' | 'failMode' | 'id'>[], event: HookEvent, problem: string) {
  const decisions = yield* Effect.forEach(
    Array.filter(policies, (policy) => {
      return Array.contains(policy.events, event);
    }),
    (policy) => {
      return unread(policy, event, problem);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return mergeDecisions(decisions);
});
