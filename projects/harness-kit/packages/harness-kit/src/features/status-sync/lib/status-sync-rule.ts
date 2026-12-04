import { Array, Effect, Function, Option, pipe, String, Struct } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { branchPullRequest } from '#src/features/forge/lib/branch-pull-request.ts';
import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { recordCommandClaims } from '#src/features/session/lib/command-claims.ts';
import { type Objection, stopCheck, type StopInput } from '#src/features/session/lib/stop-check.ts';
import type { ClaimingCommands } from '#src/features/session/model/claimed-commands.ts';
import { decodeTouch, encodeTouch, type Touch } from '#src/features/session/model/touch.ts';
import { DEFAULT_TRANSITION_HINT, type StatusSyncOptions } from '#src/features/status-sync/model/status-sync-options.ts';
import { branchIssueKey, type IssueStage, owedRole, type OwedStatus, owedStatusFix, owedStatusReason, owedStatusState, pullRequestStage } from '#src/features/status-sync/model/status-sync.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * The commands that record their branch before they run: a merge, since `--delete-branch` switches the branch away.
 */
const BEFORE: ClaimingCommands = {
  git: [],
  pullRequest: ['merge'],
};

/**
 * The commands that record their branch once they ran: a push, and a pull request created, marked ready or merged.
 */
const AFTER: ClaimingCommands = {
  git: ['push'],
  pullRequest: ['create', 'merge', 'ready'],
};

/**
 * The folder of the session state that holds the branches a push or a pull request command claimed: the only branches
 * the check judges, so a branch the session only edited is never blocked.
 */
const CLAIMS = 'status-claims';

/**
 * How many hexadecimal digits of a fingerprint name a claim's entry.
 */
const ENTRY_NAME_LENGTH = 16;

/**
 * A touched branch's issue key.
 */
interface ClaimedIssue {
  readonly key: string;
  readonly touch: Touch;
}

/**
 * What judging one stop needs besides the claimed issue: the options and the repository's default branch, read once.
 */
interface StatusContext {
  readonly defaultBranch: Effect.Effect<string, ExternalFailure>;
  readonly options: StatusSyncOptions;
}

/**
 * Whether an issue is a plain one (level 0, or of no type): only a plain issue follows its pull request.
 */
const isPlain = (level: Option.Option<number>) => {
  return Option.match(level, {
    onNone: Function.constTrue,
    onSome: (found) => {
      return found === 0;
    },
  });
};

/**
 * The branch a merged pull request counts as merged into the default branch against: the default branch, read only
 * for a merged one.
 */
const mergedBase = (pullRequest: PullRequest, context: StatusContext) => {
  if (pullRequest.state !== 'merged') {
    return Effect.succeed('');
  }

  return context.defaultBranch;
};

/**
 * What a claimed issue owes its pull request, if anything.
 */
const owedFor = Effect.fnUntraced(function* (claim: ClaimedIssue, pullRequest: PullRequest, context: StatusContext) {
  const base = yield* mergedBase(pullRequest, context);
  const stage = pullRequestStage(pullRequest, base);

  if (Option.isNone(stage)) {
    return Option.none<OwedStatus>();
  }

  const issue = yield* Tracker.use((tracker) => {
    return tracker.getIssue({
      fields: [],
      key: claim.key,
    });
  });

  const level = Option.map(issue.type, Struct.get('level'));

  const issueStage: IssueStage = {
    key: claim.key,
    stage: stage.value,
    status: issue.status,
  };

  const role = owedRole(issueStage, context.options);

  return Option.map(Option.filter(role, Function.constant(isPlain(level))), (expected): OwedStatus => {
    return {
      ...issueStage,
      expected,
      pullRequest,
    };
  });
});

/**
 * What one claimed issue owes, against the pull request its branch answers for; none without one.
 */
const owedBy = Effect.fnUntraced(function* (claim: ClaimedIssue, context: StatusContext) {
  const pullRequest = yield* branchPullRequest(claim.touch.branch, context.options.copies);

  if (Option.isNone(pullRequest)) {
    return Option.none<OwedStatus>();
  }

  return yield* owedFor(claim, pullRequest.value, context);
});

/**
 * The issues the touched branches name, each once however many branches name it.
 */
const claimedIssues = (touches: readonly Touch[], options: StatusSyncOptions) => {
  const claims = Array.map(touches, (touch) => {
    return Option.map(branchIssueKey(touch.branch, options), (key): ClaimedIssue => {
      return {
        key,
        touch,
      };
    });
  });

  return Array.dedupeWith(Array.getSomes(claims), (first, second) => {
    return first.key === second.key;
  });
};

/**
 * The objection to the issues that lag behind their pull requests.
 */
const owedObjection = (owed: readonly OwedStatus[], options: StatusSyncOptions): Objection => {
  const fixes = Array.join(Array.map(owed, owedStatusFix(options)), '\n');

  return {
    ...ownFixWhen(options.transitionHint !== DEFAULT_TRANSITION_HINT),
    fix: `${fixes}\nIf an issue rightly stays where it is, say why in your hand-off and end the turn again.`,
    reason: Array.join(Array.map(owed, owedStatusReason), '\n'),
    state: Array.join(Array.map(owed, owedStatusState), '\n'),
  };
};

/**
 * Remembers the branches a claiming command recorded as the check's own claims, one entry each.
 */
const rememberClaims = Effect.fnUntraced(function* (input: HookInput, touches: readonly Touch[]) {
  const sessionState = yield* SessionState;

  yield* Effect.forEach(
    touches,
    Effect.fnUntraced(function* (touch: Touch) {
      const text = yield* encodeTouch(touch);
      const fingerprint = yield* sessionState.fingerprint(text);

      yield* sessionState.write(input, `${CLAIMS}/${pipe(fingerprint, String.slice(0, ENTRY_NAME_LENGTH))}`, text);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The branches the session's pushes and pull request commands claimed; an entry that does not read as one is skipped.
 */
const sessionClaims = Effect.fnUntraced(function* (input: StopInput) {
  const sessionState = yield* SessionState;
  const texts = yield* sessionState.list(input, CLAIMS);

  const claims = yield* Effect.forEach(
    texts,
    (text) => {
      return Effect.option(decodeTouch(text));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(claims);
});

/**
 * The `judge` of the status-follows-PR check (P15): each issue a claimed branch names, against the pull request its
 * branch answers for. Only branches a push or a pull request command claimed are judged, never one the session only
 * edited.
 */
const judgeStatus = (options: StatusSyncOptions) => {
  return Effect.fnUntraced(function* (_touches: readonly Touch[], input: StopInput) {
    const touches = yield* sessionClaims(input);
    const forge = yield* Forge;

    const defaultBranch = yield* Effect.cached(
      Effect.map(forge.repoGet({}), (repository) => {
        return repository.defaultBranch;
      }),
    );

    const context: StatusContext = {
      defaultBranch,
      options,
    };

    const owed = yield* Effect.forEach(
      claimedIssues(touches, options),
      (claim) => {
        return owedBy(claim, context);
      },
      {
        concurrency: 1,
      },
    );

    const found = Array.getSomes(owed);

    return Option.liftPredicate(owedObjection(found, options), () => {
      return Array.isReadonlyArrayNonEmpty(found);
    });
  });
};

/**
 * Records the branch a claiming command runs on, when it names an issue: before a `gh pr merge`, after a push or a
 * pull request created, marked ready or merged; as a Touch, so the stop check runs, and as the check's own claim.
 */
const recordClaims = (input: HookInput, options: StatusSyncOptions) => {
  const commands = HookInputSchema.guards.PreToolUse(input) ? BEFORE : AFTER;

  return Effect.gen(function* () {
    const touches = yield* recordCommandClaims(input, commands, (branch) => {
      return Option.isSome(branchIssueKey(branch, options));
    });

    yield* rememberClaims(input, touches);

    return DecisionSchema.cases.Allow.make({});
  });
};

/**
 * The `run` of the status-follows-PR Policy: records claims on Bash calls, and at a stop judges them once per state.
 */
export const statusSyncRule = (options: StatusSyncOptions, { id }: ConstructedEntry): RuleRun => {
  const atStop = stopCheck({
    id,
    judge: judgeStatus(options),
  });

  return Effect.fnUntraced(function* (input: HookInput) {
    if (HookInputSchema.isAnyOf(['Stop', 'SubagentStop'])(input)) {
      return yield* atStop(input);
    }

    return yield* recordClaims(input, options);
  });
};
