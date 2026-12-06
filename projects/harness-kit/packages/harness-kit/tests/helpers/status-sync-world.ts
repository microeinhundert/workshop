import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { Array, Effect, Predicate, type Schema } from 'effect';

import type { ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import type { IssueDetails, IssueStatus } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { bashAfter, handOffRule, issueOf, issuesByKey, pullRequestForge, pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';

/**
 * The roles of the test board, in workflow order.
 */
export const BOARD = {
  roles: [
    {
      role: 'pre_work',
      status: 'Next up',
    },
    {
      role: 'in_flight',
      status: 'In Progress',
    },
    {
      role: 'first_review',
      status: 'In Review',
    },
    {
      role: 'deploy_queue',
      status: 'Deploying',
    },
  ],
};

/**
 * A test world: a clone whose branch a push claimed, and claimed worktree copies before it; the clone then ends on a
 * branch before the stop.
 */
interface World {
  /**
   * The branch a push claimed.
   */
  readonly branch?: string;
  /**
   * The calls, which run in order.
   */
  readonly calls?: (root: string) => readonly HookInput[];
  /**
   * The claimed worktree copies before the clone's.
   */
  readonly copies?: readonly string[];
  /**
   * Whether the branch is only edited.
   */
  readonly editedOnly?: boolean;
  /**
   * The branch the clone then ends on before the stop.
   */
  readonly endOn?: string;
  readonly issues?: readonly IssueDetails[];
  readonly options?: Schema.Json;
  readonly pullRequests?: {
    readonly [key: string]: PullRequest;
  };
  readonly touched?: boolean;
}

/**
 * A status of the given name and category.
 */
export const status = (name: string, category: IssueStatus['category'] = 'in_progress'): IssueStatus => {
  return {
    category,
    name,
  };
};

/**
 * Records a branch for the check: a push from it, as the check's claim, unless the world only edits it, which records a
 * Touch alone.
 */
type Claim = (root: string) => Effect.Effect<unknown, never, ConstructorServices>;

/**
 * How a world's branches are recorded: the session's stop, and the claim a push records.
 */
interface Recording {
  readonly claim: Claim;
  readonly stop: StopInput;
}

/**
 * Checks out the world's worktree copies, each claimed by a push, and then its branch: claimed by a push, only edited
 * (`editedOnly`), or neither (`touched: false`).
 */
const checkOutWorld = Effect.fnUntraced(function* (root: string, world: World, { claim, stop }: Recording) {
  const branch = world.branch ?? 'feature/hap-12-login';

  yield* Effect.forEach(
    world.copies ?? [],
    (copy) => {
      return touchBranch(root, copy, stop).pipe(Effect.andThen(claim(root)), Effect.andThen(git(root, ['checkout', '--quiet', 'main'])));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  if (world.touched === false) {
    yield* git(root, ['checkout', '--quiet', '-b', branch]);

    return;
  }

  yield* touchBranch(root, branch, stop);

  if (world.editedOnly !== true) {
    yield* claim(root);
  }
});

/**
 * Ends the world on its `endOn` branch, if it names one.
 */
const endWorld = (root: string, world: World) => {
  if (Predicate.isUndefined(world.endOn)) {
    return Effect.void;
  }

  return Effect.asVoid(git(root, ['checkout', '--quiet', world.endOn]));
};

/**
 * The status check of a world on its stand-in forge and tracker: how it runs a call, and what each was asked.
 */
const statusRunner = Effect.fnUntraced(function* (root: string, world: World) {
  const { asked, forge } = yield* pullRequestForge(world.pullRequests ?? {});

  const { calls, tracker } = yield* recordingTracker({
    getIssue: issuesByKey(world.issues ?? []),
  });

  const rule = yield* handOffRule('status-sync', world.options ?? BOARD);

  /**
   * Runs the check on one call, on the stand-ins.
   */
  const run = (input: HookInput) => {
    return rule.run(input).pipe(placedAt(root), Effect.provideService(Forge, forge), Effect.provideService(Tracker, tracker));
  };

  return {
    asked,
    calls,
    run,
  };
});

/**
 * Runs the status check on a world, ending with a stop, and answers the stop's decision and what was asked.
 */
export const statusWorld = Effect.fnUntraced(function* (world: World) {
  const { root } = yield* clonedRepository();
  const stop = yield* stopWith(root);
  const { asked, calls, run } = yield* statusRunner(root, world);

  yield* checkOutWorld(root, world, {
    claim: (folder) => {
      return Effect.orDie(run(bashAfter('git push', folder)));
    },
    stop,
  });

  yield* Effect.forEach(world.calls?.(root) ?? [], run, {
    concurrency: 1,
    discard: true,
  });
  yield* endWorld(root, world);

  const decision = yield* run(stop);
  const made = yield* calls;

  return {
    asked: yield* asked,
    decision,
    root,
    run,
    stop,
    trackerCalls: Array.map(made, (call) => {
      return call.method;
    }),
  };
});

/**
 * A world of one touched branch whose pull request and issue are given.
 */
export const pairWorld = (pullRequest: Partial<PullRequest>, issue: Partial<IssueDetails>) => {
  const branch = 'feature/hap-12-login';

  return statusWorld({
    branch,
    issues: [issueOf('HAP-12', issue)],
    pullRequests: {
      [branch]: pullRequestOf(branch, pullRequest),
    },
  });
};
