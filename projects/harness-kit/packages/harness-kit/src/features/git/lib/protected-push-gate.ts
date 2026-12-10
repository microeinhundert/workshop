import { Array, Effect, Function, Match, Option, pipe, String } from 'effect';

import { refusal } from '#src/features/git/lib/bash-guard.ts';
import { currentBranch, readLines, settingValue } from '#src/features/git/lib/git-facts.ts';
import { listed } from '#src/features/git/model/branch-conventions.ts';
import { namesBranchOnly, type PushArguments, refspecDestination } from '#src/features/git/model/push-arguments.ts';
import type { PushTargetOptions } from '#src/features/git/model/push-target.ts';
import type { GitCommand, GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * A push as the gates judge it: the command, its arguments, where it runs (none: a folder the guard cannot follow),
 * the branch checked out there, the remote it names, else the forge remote, and the shared branches no push may write.
 */
export interface PushContext {
  readonly args: PushArguments;
  readonly branch: Option.Option<string>;
  readonly location: Option.Option<GitLocation>;
  readonly push: GitCommand;
  readonly remote: string;
  readonly sharedBranches: readonly string[];
}

/**
 * The `push.default` modes that push a named branch to its upstream.
 */
const UPSTREAM_MODES = ['tracking', 'upstream'];

/**
 * What every refusal of a shared branch ends with.
 */
const OWN_RUN = 'If you genuinely need to move a shared branch, run the push yourself, outside the agent.';

/**
 * The branch a `branch.<name>.merge` setting names, without `refs/heads/`.
 */
const mergedBranch = (merge: string) => {
  return pipe(merge, String.replace(/^refs\/heads\//u, ''));
};

/**
 * The step that pushes the work somewhere of its own: from a shared branch, a new branch first; from any other branch,
 * that branch.
 */
const ownPushStep = (context: PushContext) => {
  return Option.match(
    Option.filter(context.branch, (branch) => {
      return !listed(context.sharedBranches, branch);
    }),
    {
      onNone: () => {
        const tracked = Option.getOrElse(context.branch, Function.constant('<shared branch>'));

        return `Move the work onto a branch of its own: git switch -c <task type>/<issue key>-<slug> --no-track ${context.remote}/${tracked}, then push that branch.`;
      },
      onSome: (branch) => {
        return `Push your own branch: git push ${context.remote} HEAD:refs/heads/${branch}.`;
      },
    },
  );
};

/**
 * The refusal of a push to a shared branch.
 */
const sharedBranchRefusal = (context: PushContext, destination: string) => {
  return refusal(`Blocked: this push writes to ${destination}, a shared branch.`, `${ownPushStep(context)} ${OWN_RUN}`);
};

/**
 * The branch a refspec writes, `HEAD` read as the current branch (none when `HEAD` is detached or unknown).
 */
const writtenBranch = (refspec: string, branch: Option.Option<string>): Option.Option<string> => {
  return Match.value(refspecDestination(refspec)).pipe(
    Match.when('HEAD', Function.constant(branch)),
    Match.orElse((destination) => {
      return Option.some(destination);
    }),
  );
};

/**
 * The first shared branch a refspec of the push writes to.
 */
const sharedRefspec = (context: PushContext) => {
  const written = Array.getSomes(
    Array.map(context.args.refspecs, (refspec) => {
      return writtenBranch(refspec, context.branch);
    }),
  );

  return Array.findFirst(written, (branch) => {
    return listed(context.sharedBranches, branch);
  });
};

/**
 * The local branches of the repository a push runs in; none where git does not list them.
 */
const localBranches = (location: GitLocation) => {
  return readLines(location, ['for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/']);
};

/**
 * The refusal of a push of every local branch (`--all`, `--branches`): when one of them is shared, or when git does not
 * list them, so which branches it writes is unknown.
 */
const everyBranchRefusal = Effect.fnUntraced(function* (context: PushContext, location: GitLocation) {
  if (!context.args.everyBranch) {
    return Option.none();
  }

  const branches = yield* localBranches(location);

  if (Option.isNone(branches)) {
    return refusal('Blocked: this push writes every local branch, and git did not list them, so whether it writes a shared branch is unknown.', `Push your branches by name: git push ${context.remote} <branch>:refs/heads/<branch>. ${OWN_RUN}`);
  }

  return Option.flatMap(
    Array.findFirst(branches.value, (branch) => {
      return listed(context.sharedBranches, branch);
    }),
    (branch) => {
      return sharedBranchRefusal(context, branch);
    },
  );
});

/**
 * The `push.default` a push runs with: a `-c push.default=…` on the push itself, else the repository's setting.
 */
const pushDefault = Effect.fnUntraced(function* (context: PushContext, location: GitLocation) {
  const given = pipe(
    Array.findLast(context.push.invocation.configs, String.startsWith('push.default=')),
    Option.map((setting) => {
      return pipe(setting, String.slice('push.default='.length));
    }),
  );

  if (Option.isSome(given)) {
    return given;
  }

  return yield* settingValue(location, 'push.default');
});

/**
 * The upstream branches of the branches a push names, as their `branch.<name>.merge` settings give them.
 */
const upstreamsOf = (location: GitLocation, names: readonly string[]) => {
  return Effect.forEach(
    names,
    (name) => {
      return Effect.map(
        settingValue(location, `branch.${name}.merge`),
        Option.map((merge) => {
          return {
            merge: mergedBranch(merge),
            name,
          };
        }),
      );
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * The refusal of a named branch whose upstream is a shared branch when `push.default` pushes it there.
 */
const upstreamModeRefusal = Effect.fnUntraced(function* (context: PushContext, location: GitLocation) {
  const mode = yield* pushDefault(context, location);

  if (
    !Option.exists(mode, (value) => {
      return Array.contains(UPSTREAM_MODES, value);
    })
  ) {
    return Option.none();
  }

  const upstreams = yield* upstreamsOf(location, Array.filter(context.args.refspecs, namesBranchOnly));

  return pipe(
    Array.getSomes(upstreams),
    Array.findFirst(({ merge }) => {
      return listed(context.sharedBranches, merge);
    }),
    Option.flatMap(({ merge, name }) => {
      return refusal(
        `Blocked: push.default sends ${name} to its upstream ${merge}, a shared branch.`,
        `Repoint the branch first: git branch --set-upstream-to=${context.remote}/${name} ${name}, then push it by name: git push ${context.remote} ${name}:refs/heads/${name}. ${OWN_RUN}`,
      );
    }),
  );
});

/**
 * The refusal of a bare push from a shared branch, or from a branch whose upstream is one.
 */
const barePushRefusal = Effect.fnUntraced(function* (context: PushContext, location: GitLocation) {
  const branch = Option.getOrElse(context.branch, Function.constant('HEAD'));

  if (listed(context.sharedBranches, branch)) {
    return sharedBranchRefusal(context, branch);
  }

  const merge = yield* settingValue(location, `branch.${branch}.merge`);

  return pipe(
    merge,
    Option.map(mergedBranch),
    Option.filter((upstream) => {
      return listed(context.sharedBranches, upstream);
    }),
    Option.flatMap((upstream) => {
      return refusal(
        `Blocked: this bare push would write to ${upstream}, the shared branch ${branch} tracks.`,
        `Repoint the upstream: git branch --set-upstream-to=${context.remote}/${branch} ${branch} once that exists, or push by name: git push -u ${context.remote} HEAD:refs/heads/${branch}; create branches with --no-track. ${OWN_RUN}`,
      );
    }),
  );
});

/**
 * The shared branch a `--mirror` push writes, as it writes (or deletes) every ref of the remote: the first one listed.
 */
const mirroredBranch = (context: PushContext) => {
  if (!context.args.mirror) {
    return Option.none();
  }

  return Array.head(context.sharedBranches);
};

/**
 * The refusal of a push the guard can place: of every local branch when one is shared, else of a named branch
 * `push.default` sends to a shared upstream, else of a bare push from or to a shared branch.
 */
const placedRefusal = Effect.fnUntraced(function* (context: PushContext, location: GitLocation) {
  const everyBranch = yield* everyBranchRefusal(context, location);

  if (Option.isSome(everyBranch)) {
    return everyBranch;
  }

  const upstream = yield* upstreamModeRefusal(context, location);

  if (Option.isSome(upstream) || Array.isReadonlyArrayNonEmpty(context.args.refspecs) || context.args.wholeRemote) {
    return upstream;
  }

  return yield* barePushRefusal(context, location);
});

/**
 * Whether a push writes the current branch, or a branch by its name only, which a folder the guard cannot place leaves
 * unknown.
 */
const needsPlace = (args: PushArguments) => {
  if (args.everyBranch) {
    return true;
  }

  if (args.wholeRemote || args.deleting) {
    return false;
  }

  return !Array.isReadonlyArrayNonEmpty(args.refspecs) || Array.some(args.refspecs, namesBranchOnly);
};

/**
 * The refusal of a push the guard cannot place that writes the current branch or a branch by name, unless
 * `unknownLocation` allows it.
 */
const unplacedRefusal = (options: PushTargetOptions, args: PushArguments) => {
  if (options.unknownLocation === 'allow' || !needsPlace(args)) {
    return Option.none();
  }

  return refusal('Blocked: this push runs in a folder the guard cannot place, so which branch it writes is unknown.', 'Run it from the repository’s own folder and name the branch: git push -u origin HEAD.');
};

/**
 * Gate 1 of `push-target`: refuses a push that writes to a shared branch, through a refspec, `--mirror` (every ref of
 * the remote), `--all` or `--branches` (every local branch), the branch's upstream or `push.default`, and, unless
 * `unknownLocation` allows it, a push whose branch depends on a folder it cannot place.
 */
export const sharedBranchGate = Effect.fn('sharedBranchGate')(function* (options: PushTargetOptions, context: PushContext) {
  const shared = Option.orElse(sharedRefspec(context), () => {
    return mirroredBranch(context);
  });

  if (Option.isSome(shared)) {
    return sharedBranchRefusal(context, shared.value);
  }

  if (Option.isNone(context.location)) {
    return unplacedRefusal(options, context.args);
  }

  return yield* placedRefusal(context, context.location.value);
});

/**
 * The branch checked out where a push runs; none where it cannot be placed or `HEAD` is detached.
 */
export const pushBranch = (location: Option.Option<GitLocation>) => {
  return Option.match(location, {
    onNone: () => {
      return Effect.succeed(Option.none<string>());
    },
    onSome: currentBranch,
  });
};
