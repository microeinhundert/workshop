import { Array, Duration, Effect, Function, Match, Option, pipe, Result, String } from 'effect';

import { ForgeTarget } from '#src/features/forge/model/forge-target.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { refusal } from '#src/features/git/lib/bash-guard.ts';
import { settingValue } from '#src/features/git/lib/git-facts.ts';
import type { PushContext } from '#src/features/git/lib/protected-push-gate.ts';
import { listed } from '#src/features/git/model/branch-conventions.ts';
import { branchKey, bypassedPullRequest, type OpenPullRequest } from '#src/features/git/model/pull-request-heads.ts';
import { deletesDestination, refspecDestination } from '#src/features/git/model/push-arguments.ts';
import type { PushTargetOptions } from '#src/features/git/model/push-target.ts';
import type { GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * A push the head gate judges: placed, on a branch.
 */
interface PlacedPush {
  readonly branch: string;
  readonly context: PushContext;
  readonly location: GitLocation;
}

/**
 * The branches an explicit push writes, `HEAD` read as the current branch; deletions write none.
 */
const refspecDestinations = ({ branch, context }: PlacedPush) => {
  return Array.filterMap(context.args.refspecs, (refspec) => {
    const deletedByName = context.args.deleting && !pipe(refspec, String.includes(':'));

    if (deletesDestination(refspec) || deletedByName) {
      return Result.failVoid;
    }

    return Result.succeed(Match.value(refspecDestination(refspec)).pipe(Match.when('HEAD', Function.constant(branch)), Match.orElse(Function.identity<string>)));
  });
};

/**
 * The branch a bare push writes: the upstream's branch when it tracks one on the forge remote the push goes to, the
 * current branch without an upstream or when the push names another remote, and none when it tracks another remote.
 */
const bareDestination = Effect.fnUntraced(function* (options: PushTargetOptions, { branch, context, location }: PlacedPush) {
  const upstreamRemote = yield* settingValue(location, `branch.${branch}.remote`);
  const merge = yield* settingValue(location, `branch.${branch}.merge`);

  if (Option.isNone(upstreamRemote) || Option.isNone(merge)) {
    return [branch];
  }

  if (Option.isSome(context.args.remote) && !Option.contains(context.args.remote, upstreamRemote.value)) {
    return [branch];
  }

  if (upstreamRemote.value !== options.forgeRemote) {
    return [];
  }

  return [pipe(merge.value, String.replace(/^refs\/heads\//u, ''))];
});

/**
 * Whether the head gate looks at a destination: not a deploy branch, not under an exempt prefix, and naming an issue
 * key.
 */
const gated = (options: PushTargetOptions, deployBranches: readonly string[]) => {
  return (destination: string) => {
    const exempt = Array.some(options.pullRequestHead.exempt, (prefix) => {
      return pipe(destination, String.startsWith(prefix));
    });

    if (exempt || listed(deployBranches, destination)) {
      return false;
    }

    return Option.isSome(branchKey(destination, options.pullRequestHead.keyPattern));
  };
};

/**
 * The forge target of a push: the folder it runs in, whose repository the forge infers.
 */
const inFolder = (folder: string) => {
  return ForgeTarget.of({
    folder: Option.some(folder),
    repository: Option.none(),
  });
};

/**
 * The open pull requests of the forge, if it answers in time with fewer than the limit; none otherwise (no forge, a
 * failure, a hang, or a full page that may leave some out).
 */
const openPullRequests = Effect.fnUntraced(function* (options: PushTargetOptions, folder: string) {
  const forge = yield* Effect.serviceOption(Forge);
  const { limit, timeoutMillis } = options.pullRequestHead;

  if (Option.isNone(forge)) {
    return Option.none<readonly OpenPullRequest[]>();
  }

  const listing = yield* forge.value
    .prList({
      head: Option.none(),
      limit,
      state: 'open',
    })
    .pipe(Effect.provideService(ForgeTarget, inFolder(folder)), Effect.timeout(Duration.millis(timeoutMillis)), Effect.option);

  return pipe(
    listing,
    Option.map(({ pullRequests }) => {
      return pullRequests;
    }),
    Option.filter((pullRequests) => {
      return pullRequests.length < limit;
    }),
  );
});

/**
 * The push the head gate judges, or none where it stands down: the gate is off, the push names another remote than
 * the forge's, cannot be placed or runs on a detached `HEAD`.
 */
const placedPush = (options: PushTargetOptions, context: PushContext): Option.Option<PlacedPush> => {
  const otherRemote = Option.isSome(context.args.remote) && !Option.contains(context.args.remote, options.forgeRemote);

  if (!options.pullRequestHead.enabled || otherRemote) {
    return Option.none();
  }

  return Option.map(Option.all([context.location, context.branch]), ([location, branch]) => {
    return {
      branch,
      context,
      location,
    };
  });
};

/**
 * The refusal of a push to a destination that bypasses an open pull request's head.
 */
const headRefusal = (options: PushTargetOptions, destination: string, open: readonly OpenPullRequest[]) => {
  const bypassed = bypassedPullRequest(destination, {
    copies: options.copies,
    keyPattern: options.pullRequestHead.keyPattern,
    pullRequests: open,
  });

  return Option.flatMap(bypassed, ({ key, pullRequest }) => {
    return refusal(
      `Blocked: this push writes to ${destination}, and pull request #${pullRequest.number} for ${key} tracks ${pullRequest.head}.`,
      `Push to the pull request's head: git push ${options.forgeRemote} HEAD:refs/heads/${pullRequest.head}. If ${destination} is a stray branch, remove it: git push ${options.forgeRemote} :refs/heads/${destination}.`,
    );
  });
};

/**
 * Gate 2 of `push-target`: refuses a push to a branch that carries the issue key of the one open pull request for
 * that key without being its head, naming the head to push to. It asks the forge only when a destination is gated,
 * and stands down when the push cannot be placed, names another remote or runs on a detached `HEAD`.
 */
export const pullRequestHeadGate = Effect.fn('pullRequestHeadGate')(function* (options: PushTargetOptions, context: PushContext, deployBranches: readonly string[]) {
  const placed = placedPush(options, context);

  if (Option.isNone(placed)) {
    return Option.none();
  }

  const explicit = Array.isReadonlyArrayNonEmpty(context.args.refspecs) || context.args.wholeRemote;
  const written = explicit ? refspecDestinations(placed.value) : yield* bareDestination(options, placed.value);
  const destinations = Array.filter(written, gated(options, deployBranches));

  if (!Array.isReadonlyArrayNonEmpty(destinations)) {
    return Option.none();
  }

  const pullRequests = yield* openPullRequests(options, placed.value.location.folder);

  return Option.flatMap(pullRequests, (open) => {
    const refusals = Array.map(destinations, (destination) => {
      return headRefusal(options, destination, open);
    });

    return Array.head(Array.getSomes(refusals));
  });
});
