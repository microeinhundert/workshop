import { type Location, parse } from '@microeinhundert/harness-kit-shell-syntax';
import { Effect, Function, Option, Predicate } from 'effect';

import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type BashCall, bashCallOf } from '#src/features/git/model/bash-call.ts';
import type { GitReadFailed } from '#src/features/git/model/git-failures.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';

/**
 * The Decision of a call no guard objects to.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * What a refusal adds when the command line could not be read completely.
 */
const PARTIAL_NOTE = 'The command line could not be read completely, so it was judged on the part that could.';

/**
 * A refusal of a command line the parser could read only in part says so; any other Decision stays as it is.
 */
const notedDecision = (decision: Decision, command: string): Decision => {
  const read = parse(command, {
    backticks: 'text',
  });

  if (!DecisionSchema.guards.Deny(decision) || !Predicate.isTagged(read, 'Partial')) {
    return decision;
  }

  return DecisionSchema.cases.Deny.make({
    fix: decision.fix,
    reason: `${decision.reason} ${PARTIAL_NOTE}`,
  });
};

/**
 * What a command guard judges a Bash call by: the call, where its command line starts and the hook call itself, which a
 * guard that keeps session state keys it by.
 */
export type BashJudge<Requirements, Failure extends Error = GitReadFailed> = (call: BashCall, start: Location, input: HookInput) => Effect.Effect<Option.Option<Decision>, Failure, Requirements>;

/**
 * The rule of a guard over Bash command lines. The events it runs for, with `Bash` as its only tool, are its
 * constructor's (`guard-constructors.ts`).
 */
export interface BashRule<Requirements> {
  /**
   * Decides one call, as the `run` of a Policy does.
   */
  readonly run: Policy<Requirements>['run'];
}

/**
 * The rule of a guard over Bash command lines: every other call is allowed, and a Bash call gets the judge's Decision,
 * or is allowed when the judge has none. A line the parser reads only in part is judged on the commands it recovered,
 * and a refusal of it says so.
 */
export const bashRule = <Requirements, Failure extends Error = GitReadFailed>(judge: BashJudge<Requirements, Failure>): BashRule<Requirements> => {
  return {
    run: (input) => {
      return Option.match(bashCallOf(input), {
        onNone: () => {
          return Effect.succeed(ALLOW);
        },
        onSome: Effect.fnUntraced(function* (call) {
          const start = yield* commandStart(call.cwd);
          const decision = yield* judge(call, start, input);

          return notedDecision(Option.getOrElse(decision, Function.constant(ALLOW)), call.command);
        }),
      });
    },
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
