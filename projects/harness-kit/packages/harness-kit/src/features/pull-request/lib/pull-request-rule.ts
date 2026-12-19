import { Array, Effect, Function, Option, Struct } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry, ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { pullRequestBodyRun } from '#src/features/pull-request/lib/pull-request-body.ts';
import { CURRENCY_CLAIMS, judgePullRequestCurrent } from '#src/features/pull-request/lib/pull-request-current.ts';
import { judgePullRequestExists } from '#src/features/pull-request/lib/pull-request-exists.ts';
import { DEFAULT_CREATE_HINT, type PullRequestOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import { recordCommandClaims } from '#src/features/session/lib/command-claims.ts';
import { type Objection, stopCheck, type StopInput } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * The parts of the objections, each joined by the separator.
 */
const joinedPart = (all: readonly Objection[], part: 'fix' | 'reason' | 'state', separator: string) => {
  return Array.join(
    Array.map(all, (one) => {
      return one[part];
    }),
    separator,
  );
};

/**
 * The objections of the sections that object, as one: their reasons, fixes and states joined.
 */
const joinedObjection = (objections: readonly Option.Option<Objection>[]): Option.Option<Objection> => {
  const all = Array.getSomes(objections);

  const joined: Objection = {
    ...ownFixWhen(
      Array.some(all, ({ ownFix }) => {
        return ownFix === true;
      }),
    ),
    fix: joinedPart(all, 'fix', '\n\n'),
    reason: joinedPart(all, 'reason', '\n'),
    state: joinedPart(all, 'state', '\n'),
  };

  return Option.liftPredicate(joined, () => {
    return Array.isReadonlyArrayNonEmpty(all);
  });
};

/**
 * An objection that keeps its fix against an entry's `hint` when `own`: an option of the Policy wrote the fix.
 */
const ownedFix = (own: boolean) => {
  return (objection: Objection): Objection => {
    return Struct.assign(objection, ownFixWhen(own));
  };
};

/**
 * The exists section's objection, none when it is off.
 */
const existsObjection = (options: PullRequestOptions, touches: readonly [Touch, ...Touch[]], input: StopInput) => {
  if (options.exists === false) {
    return Effect.succeedNone;
  }

  const { createHint } = options.exists;

  return judgePullRequestExists(Struct.assign(options, options.exists))(touches, input).pipe(Effect.map(Option.map(ownedFix(createHint !== DEFAULT_CREATE_HINT))));
};

/**
 * The currency section's objection, none when it is off.
 */
const currencyObjection = (options: PullRequestOptions, touches: readonly [Touch, ...Touch[]]) => {
  if (options.currency === false) {
    return Effect.succeedNone;
  }

  return judgePullRequestCurrent(Struct.assign(options, options.currency))(touches);
};

/**
 * The `judge` of the pull request stop check: the exists and currency sections that are on, their objections joined,
 * so the check blocks once per state of both.
 */
const judgePullRequests = (options: PullRequestOptions) => {
  return Effect.fnUntraced(function* (touches: readonly [Touch, ...Touch[]], input: StopInput) {
    const exists = yield* existsObjection(options, touches, input);
    const current = yield* currencyObjection(options, touches);

    return joinedObjection([exists, current]);
  });
};

/**
 * What {@link pullRequestRuleWith} decides: what a rule decides, with the git reads it asks in its context.
 */
type RuleRunReadingGit = (input: HookInput) => Effect.Effect<Decision, Error, ConstructorServices | GitReads | PolicyServices>;

/**
 * The `run` of the pull request Policy (P13), leaving the `GitReads` it asks to its context: after a Bash call, records
 * the branch of a commit, push, merge, revert or cherry-pick for the currency section, and checks a created or edited
 * pull request's body; at a stop, judges the touched branches' pull requests once per state.
 */
export const pullRequestRuleWith = (options: PullRequestOptions, { id }: ConstructedEntry): RuleRunReadingGit => {
  const atStop = stopCheck({
    id,
    judge: judgePullRequests(options),
  });

  /**
   * Records a claiming command and checks a created or edited body after a Bash call; judges the branches at a stop.
   */
  const run = Effect.fnUntraced(function* (input: HookInput) {
    if (!HookInputSchema.guards.PostToolUse(input)) {
      return yield* atStop(input);
    }

    if (options.currency !== false) {
      yield* recordCommandClaims(input, CURRENCY_CLAIMS, Function.constTrue);
    }

    if (options.body === false) {
      return DecisionSchema.cases.Allow.make({});
    }

    return yield* pullRequestBodyRun(options.body)(input);
  });

  return run;
};

/**
 * The `run` of the pull request Policy ({@link pullRequestRuleWith}), on the git reads of the process spawner and file
 * system the Policies are given.
 */
export const pullRequestRule = (options: PullRequestOptions, entry: ConstructedEntry): RuleRun => {
  const run = pullRequestRuleWith(options, entry);

  return (input) => {
    return run(input).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  };
};
