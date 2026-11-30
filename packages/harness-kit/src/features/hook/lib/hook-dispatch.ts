import { Array, Duration, Effect, Match } from 'effect';

import { causeProblem } from '#src/features/hook/model/cause-problem.ts';
import type { HookEvent, HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { appliesTo, type Policy } from '#src/features/hook/model/policy.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The step that clears a closed Policy that could not decide.
 */
const UNDECIDED_FIX = 'Retry the call once what the Policy needs is back; if the Policy may let calls through without deciding, give it the fail mode `open` in the harness configuration.';

/**
 * The step that clears a payload the hook could not read.
 */
const UNREAD_FIX = 'Retry the call; if it keeps failing, update harness-kit to a version that reads the payloads of this Claude Code version.';

/**
 * What a Policy's fail mode answers in place of the Decision it could not make: `open` allows, logging why, and
 * `closed` denies with the given reason and fix.
 */
const failModeDecision = (policy: Pick<Policy, 'failMode' | 'id'>, reason: string, fix: string): Effect.Effect<Decision> => {
  return Match.value(policy.failMode).pipe(
    Match.when('open', () => {
      return Effect.logWarning('policy_failed_open').pipe(
        Effect.annotateLogs({
          policy: policy.id,
        }),
        Effect.as(ALLOW),
      );
    }),
    Match.when('closed', () => {
      return Effect.succeed(
        DecisionSchema.cases.Deny.make({
          fix,
          reason,
        }),
      );
    }),
    Match.exhaustive,
  );
};

/**
 * What a Policy that could not decide answers, by its fail mode.
 */
const undecided = (policy: Pick<Policy, 'failMode' | 'id'>, problem: string) => {
  return failModeDecision(policy, `Policy ${policy.id} could not decide (${problem}) and fails closed.`, UNDECIDED_FIX);
};

/**
 * Runs one Policy on the call under its timeout; a failure, a defect or a timeout gives the Decision of its fail mode.
 * An interruption is not a Policy's failure: it stops the whole hook call, which then fails closed.
 */
const decide = <Requirements>(policy: Policy<Requirements>, input: HookInput) => {
  return Effect.suspend(() => {
    return policy.run(input);
  }).pipe(
    Effect.timeoutOrElse({
      duration: policy.timeout,
      orElse: () => {
        return undecided(policy, `it did not decide within ${Duration.format(policy.timeout)}`);
      },
    }),
    Effect.catch((error) => {
      return undecided(policy, causeProblem(error));
    }),
    Effect.catchDefect((defect) => {
      return undecided(policy, causeProblem(defect));
    }),
  );
};

/**
 * Answers a hook call: runs every Policy that applies to it concurrently, each under its own timeout, and merges their
 * Decisions in the order the Policies are given, so the first deny is that of the first Policy listed.
 */
export const dispatchHook = <Requirements>(policies: readonly Policy<Requirements>[], input: HookInput) => {
  return Effect.forEach(
    Array.filter(policies, (policy) => {
      return appliesTo(policy, input);
    }),
    (policy) => {
      return decide(policy, input);
    },
    {
      concurrency: 'unbounded',
    },
  ).pipe(Effect.map(mergeDecisions), Effect.withSpan('dispatchHook'));
};

/**
 * Answers a call of the given event whose payload the hook could not read, with the given problem: no Policy runs,
 * since none can read the call, but every closed Policy of the event denies, so a degraded dispatcher stays as strict
 * as its strictest Policies, while the open ones let the call through.
 */
export const dispatchUnreadHook = (policies: readonly Pick<Policy<unknown>, 'events' | 'failMode' | 'id'>[], event: HookEvent, problem: string) => {
  return Effect.forEach(
    Array.filter(policies, (policy) => {
      return Array.contains(policy.events, event);
    }),
    (policy) => {
      return failModeDecision(policy, `The hook could not read its ${event} payload (${problem}), and Policy ${policy.id} fails closed.`, UNREAD_FIX);
    },
    {
      concurrency: 'unbounded',
    },
  ).pipe(Effect.map(mergeDecisions), Effect.withSpan('dispatchUnreadHook'));
};
