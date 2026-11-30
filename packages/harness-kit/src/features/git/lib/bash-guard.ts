import { type Location, parse, Partial } from '@studio/shell-syntax';
import { Effect, Function, Option, Schema } from 'effect';

import type { ConstructorServices, PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { type GitReadFailed, GitReads } from '#src/features/git/api/git-reads.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type BashCall, bashCallOf } from '#src/features/git/model/bash-call.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';

/**
 * The Decision of a call no guard objects to.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * What a refusal adds when the command line could not be read completely.
 */
const PARTIAL_NOTE = 'The command line could not be read completely, so it was judged on the part that could.';

/**
 * Whether a Decision refuses the call.
 */
const isDeny = DecisionSchema.guards.Deny;

/**
 * Whether a parse result is a partial one.
 */
const isPartial = Schema.is(Partial);

/**
 * A refusal of a command line the parser could read only in part says so; any other Decision stays as it is.
 */
const notedDecision = (decision: Decision, command: string): Decision => {
  const read = parse(command, {
    backticks: 'text',
  });

  if (!isDeny(decision) || !isPartial(read)) {
    return decision;
  }

  return DecisionSchema.cases.Deny.make({
    fix: decision.fix,
    reason: `${decision.reason} ${PARTIAL_NOTE}`,
  });
};

/**
 * What a command guard judges a Bash call by: the call and where its command line starts.
 */
export type BashJudge<Requirements> = (call: BashCall, start: Location) => Effect.Effect<Option.Option<Decision>, GitReadFailed, Requirements>;

/**
 * The rule of a guard over Bash command lines: the events it runs for, `Bash` as its only tool, and its `run`.
 */
export interface BashRule<Requirements> {
  readonly events: readonly HookEvent[];
  readonly run: Policy<Requirements>['run'];
  readonly tools: readonly string[];
}

/**
 * The rule of a guard over Bash command lines for the given events: every other call is allowed, and a Bash call gets
 * the judge's Decision, or is allowed when the judge has none. A line the parser reads only in part is judged on the
 * commands it recovered, and a refusal of it says so.
 */
export const bashRule = <Requirements>(events: readonly HookEvent[], judge: BashJudge<Requirements>): BashRule<Requirements> => {
  return {
    events,
    run: (input) => {
      return Option.match(bashCallOf(input), {
        onNone: () => {
          return Effect.succeed(ALLOW);
        },
        onSome: Effect.fnUntraced(function* (call) {
          const start = yield* commandStart(call.cwd);
          const decision = yield* judge(call, start);

          return notedDecision(Option.getOrElse(decision, Function.constant(ALLOW)), call.command);
        }),
      });
    },
    tools: ['Bash'],
  };
};

/**
 * A guard's rule as a constructor gives it: its git reads run git on the constructor's process spawner.
 */
export const onLiveGit = (rule: BashRule<ConstructorServices | GitReads | PolicyServices>): PolicyRule => {
  return {
    events: rule.events,
    run: (input) => {
      return rule.run(input).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
    },
    tools: rule.tools,
  };
};

/**
 * A refusal: what the command would do and the step that does the work without it.
 */
export const refusal = (reason: string, fix: string) => {
  return Option.some(
    DecisionSchema.cases.Deny.make({
      fix,
      reason,
    }),
  );
};
