import { Array, Duration, Effect, Option, pipe, Result, String } from 'effect';

import { refusal } from '#src/features/git/lib/bash-guard.ts';
import { settingValue } from '#src/features/git/lib/git-facts.ts';
import type { PushContext } from '#src/features/git/lib/protected-push-gate.ts';
import { listed } from '#src/features/git/model/branch-conventions.ts';
import { branchKey, bypassedPullRequest, type OpenPullRequest } from '#src/features/git/model/pull-request-heads.ts';
import { deletesDestination, refspecDestination } from '#src/features/git/model/push-arguments.ts';
import type { PushTargetOptions } from '#src/features/git/model/push-target.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import type { GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * The branches an explicit push writes, `HEAD` read as the current branch; deletions write none.
 */
const refspecDestinations = (context: PushContext, branch: string) => {
  return Array.filterMap(context.args.refspecs, (refspec) => {
    const deletedByName = context.args.deleting && !pipe(refspec, String.includes(':'));

    if (deletesDestination(refspec) || deletedByName) {
      return Result.failVoid;
    }

    const destination = refspecDestination(refspec);

    return Result.succeed(destination === 'HEAD' ? branch : destination);
  });
};

/**
 * The branch a bare push writes: the upstream's branch when it tracks one on the forge remote the push goes to, the
 * current branch without an upstream or when the push names another remote, and none when it tracks another remote.
 */
const bareDestination = Effect.fnUntraced(function* (options: PushTargetOptions, context: PushContext, location: GitLocation, branch: string) {
  const upstreamRemote = yield* settingValue(location, `branch.${branch}.remote`);
  const merge = yield* settingValue(location, `branch.${branch}.merge`);

  if (Option.isNone(upstreamRemote) || Option.isNone(merge) || (Option.isSome(context.args.remote) && !Option.contains(context.args.remote, upstreamRemote.value))) {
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

    return !exempt && !listed(deployBranches, destination) && Option.isSome(branchKey(destination, options.pullRequestHead.keyPattern));
  };
};

/**
 * The open pull requests of the forge, if it answers in time with fewer than the limit; none otherwise (no forge, a
 * failure, a hang, or a full page that may leave some out).
 */
const openPullRequests = Effect.fnUntraced(function* (options: PushTargetOptions) {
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
    .pipe(Effect.timeout(Duration.millis(timeoutMillis)), Effect.option);

  return Option.filter(
    Option.map(listing, ({ pullRequests }) => pullRequests),
    (pullRequests) => pullRequests.length < limit,
  );
});

/**
 * Gate 2 of `push-target`: refuses a push to a branch that carries the issue key of the one open pull request for
 * that key without being its head, naming the head to push to. It asks the forge only when a destination is gated,
 * and stands down when the push cannot be placed, names another remote or runs on a detached `HEAD`.
 */
export const pullRequestHeadGate = Effect.fnUntraced(function* (options: PushTargetOptions, context: PushContext, deployBranches: readonly string[]) {
  const otherRemote = Option.isSome(context.args.remote) && !Option.contains(context.args.remote, options.forgeRemote);

  if (!options.pullRequestHead.enabled || otherRemote || Option.isNone(context.location) || Option.isNone(context.branch)) {
    return Option.none();
  }

  const branch = context.branch.value;
  const written = Array.isReadonlyArrayNonEmpty(context.args.refspecs) || context.args.wholeRemote ? refspecDestinations(context, branch) : yield* bareDestination(options, context, context.location.value, branch);
  const destinations = Array.filter(written, gated(options, deployBranches));

  if (!Array.isReadonlyArrayNonEmpty(destinations)) {
    return Option.none();
  }

  const pullRequests = yield* openPullRequests(options);

  return Option.flatMap(pullRequests, (open) => {
    return Array.findFirst(destinations, (destination) => {
      return bypassedPullRequest(destination, {
        copies: options.copies,
        keyPattern: options.pullRequestHead.keyPattern,
        pullRequests: open,
      }).pipe(
        Option.flatMap(({ key, pullRequest }) => {
          return refusal(
            `Blocked: this push writes to ${destination}, and pull request #${pullRequest.number} for ${key} tracks ${pullRequest.head}.`,
            `Push to the pull request's head: git push ${options.forgeRemote} HEAD:refs/heads/${pullRequest.head}. If ${destination} is a stray branch, remove it: git push ${options.forgeRemote} :refs/heads/${destination}.`,
          );
        }),
      );
    });
  });
});
