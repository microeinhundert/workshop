import { Array, Effect, Predicate, type Schema } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import type { IssueDetails, IssueStatus } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { clonedRepository, git } from '#tests/helpers/git-repositories.ts';
import { handOffRule, issueOf, issuesByKey, pullRequestForge, pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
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
 * A test world: a clone whose `branch` the session touched (unless `touched` is false), and touched worktree `copies`
 * before it; the `calls` run in order, the clone then ends on `endOn` before the stop.
 */
interface World {
  readonly branch?: string;
  readonly calls?: (root: string) => readonly HookInput[];
  readonly copies?: readonly string[];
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
 * Checks out the world's worktree copies, each touched by the session, and then its branch, touched unless the world
 * says otherwise.
 */
const checkOutWorld = Effect.fnUntraced(function* (root: string, world: World, stop: StopInput) {
  const branch = world.branch ?? 'feature/hap-12-login';

  yield* Effect.forEach(
    world.copies ?? [],
    (copy) => {
      return Effect.andThen(touchBranch(root, copy, stop), git(root, ['checkout', '--quiet', 'main']));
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
  const { root } = yield* clonedRepository;
  const stop = yield* stopWith(root);

  yield* checkOutWorld(root, world, stop);

  const { asked, calls, run } = yield* statusRunner(root, world);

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
