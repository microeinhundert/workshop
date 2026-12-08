import { Array, Effect, Equal, Function, Option, Order, pipe, Record, Ref, Result, String, Struct, Tuple } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import { Git, type GitPort } from '#src/shared/api/git.ts';
import { GitHub, type GitHubPort } from '#src/shared/api/github.ts';
import { Npm, type NpmPort } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { fakeChangesets } from '#tests/helpers/fake-changesets.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { worldNpm } from '#tests/helpers/fake-npm.ts';
import { type FakeWorld, leaves, readWorld, type RunnerReport, type World, type WorldBranch, writeWorld } from '#tests/helpers/fake-world.ts';
import { reportingRunner } from '#tests/helpers/recorded-runner.ts';

/**
 * Pushes the world's checkout as a branch made on top of its commit, replacing the branch's earlier push.
 */
const pushBranch = (name: string, message: string) => {
  return (state: World) => {
    const branch: WorldBranch = {
      changesets: state.changesets,
      message,
      parent: state.commit,
      workspaces: state.workspaces,
    };

    return Result.succeed(
      leaves(
        Struct.assign(state, {
          branches: Record.set(state.branches, name, branch),
        }),
      ),
    );
  };
};

/**
 * A commit's place in the world's history, oldest first; none for a commit outside it.
 */
const placeOf = (state: World, commit: string) => {
  return Array.findFirstIndex(state.history, (entry) => {
    return entry === commit;
  });
};

/**
 * Whether a commit reaches another in the world's history: itself, and every commit before it on the default branch.
 */
const reaches = (state: World, from: string) => {
  return (commit: string) => {
    if (commit === from) {
      return true;
    }

    return pipe(
      Option.all([placeOf(state, commit), placeOf(state, from)]),
      Option.exists(([at, head]) => {
        return at <= head;
      }),
    );
  };
};

/**
 * Whether a tag's name matches a pattern of `git tag --list`, `*` standing for any text.
 */
const matches = (pattern: string) => {
  const parts = Array.map(String.split(pattern, '*'), String.replaceAll(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  const expression = new RegExp(`^${Array.join(parts, '.*')}$`, 'u');

  return (name: string) => {
    return expression.test(name);
  };
};

/**
 * Tags as `[name, commit]` pairs, by their commit's place in the world's history, then by name.
 */
const oldestFirst = (state: World) => {
  return Order.combine(
    Order.mapInput(Order.Number, ([, commit]: readonly [string, string]) => {
      return Option.getOrElse(placeOf(state, commit), Function.constant(state.history.length));
    }),
    Order.mapInput(String.Order, Tuple.get(0)),
  );
};

/**
 * The world's tags matching a pattern that the checkout reaches and the given commit does not, oldest first.
 */
const reachedSince = (state: World, pattern: string, since: string) => {
  const matching = matches(pattern);
  const fromHead = reaches(state, state.commit);
  const fromSince = reaches(state, since);

  return pipe(
    Record.toEntries(state.tags),
    Array.filter(([name]) => {
      return matching(name);
    }),
    Array.filter(([, commit]) => {
      return fromHead(commit) && !fromSince(commit);
    }),
    Array.sort(oldestFirst(state)),
    Array.map(Tuple.get(0)),
  );
};

/**
 * The tags matching a pattern that the world's checkout reaches and the given tag does not, oldest commit first; fails,
 * as git does, where the world lacks the given tag.
 */
const tagsSince = (pattern: string, since: string) => {
  return (state: World) => {
    return Option.match(Record.get(state.tags, since), {
      onNone: () => {
        return Result.fail(
          GitCommandFailed.make({
            fix: 'Fetch the tags into the checkout.',
            message: `git knows no tag \`${since}\`.`,
          }),
        );
      },
      onSome: (commit) => {
        return Result.succeed(reachedSince(state, pattern, commit));
      },
    });
  };
};

/**
 * The commit a revision names in the world: the checked-out one for `HEAD`, a tag's, or the commit of that id.
 */
const namedCommit = (state: World, revision: string) => {
  if (revision !== 'HEAD') {
    return Option.getOrElse(Record.get(state.tags, revision), Function.constant(revision));
  }

  return state.commit;
};

/**
 * The commit a revision names in the world (`HEAD`, a tag or a commit's id), or the failure git gives for one the
 * checkout lacks: a commit neither checked out, nor in the history, nor holding files.
 */
const requireCommit = (state: World, revision: string) => {
  const commit = namedCommit(state, revision);

  if (commit === state.commit || Option.isSome(placeOf(state, commit)) || Record.has(state.trees, commit)) {
    return Result.succeed(commit);
  }

  return Result.fail(
    GitCommandFailed.make({
      fix: 'Check out the full history (`actions/checkout` with `fetch-depth: 0`) and pass a commit or ref the repository has.',
      message: `The checkout does not hold \`${revision}\`.`,
    }),
  );
};

/**
 * The files of a commit, none for a commit without an entry in the world's trees.
 */
const treeOf = (state: World, commit: string) => {
  return Option.getOrElse(Record.get(state.trees, commit), Function.constant({}));
};

/**
 * Where the history of a revision meets the checkout's: the older of the two where one reaches the other; fails where
 * neither does.
 */
const mergeBase = (revision: string) => {
  return (state: World) => {
    return Result.flatMap(requireCommit(state, revision), (commit) => {
      if (reaches(state, state.commit)(commit)) {
        return Result.succeed(commit);
      }

      if (reaches(state, commit)(state.commit)) {
        return Result.succeed(state.commit);
      }

      return Result.fail(
        GitCommandFailed.make({
          fix: 'Pass a base whose history the checked-out commit shares.',
          message: `The checkout has no history in common with \`${revision}\`.`,
        }),
      );
    });
  };
};

/**
 * The paths whose text differs between a commit and the checked-out one, a file only one holds included.
 */
const changedPaths = (commit: string) => {
  return (state: World) => {
    return Result.map(requireCommit(state, commit), (from) => {
      const before = treeOf(state, from);
      const after = treeOf(state, state.commit);

      return Array.filter(Array.dedupe([...Record.keys(before), ...Record.keys(after)]), (path) => {
        return !Equal.equals(Record.get(before, path), Record.get(after, path));
      });
    });
  };
};

/**
 * A file's text at a revision, none where the revision's commit does not hold it.
 */
const fileAt = (revision: string, path: string) => {
  return (state: World) => {
    return Result.map(requireCommit(state, revision), (commit) => {
      return Record.get(treeOf(state, commit), path);
    });
  };
};

/**
 * The newest tag the checkout reaches that matches a pattern, none where there is none.
 */
const nearestTag = (pattern: string) => {
  return (state: World) => {
    const matching = matches(pattern);
    const fromHead = reaches(state, state.commit);

    return pipe(
      Record.toEntries(state.tags),
      Array.filter(([name, commit]) => {
        return matching(name) && fromHead(commit);
      }),
      Array.sort(oldestFirst(state)),
      Array.last,
      Option.map(Tuple.get(0)),
    );
  };
};

/**
 * A read of the world's git history, failing as git does.
 */
const readHistory = <Value>(world: FakeWorld, read: (state: World) => Result.Result<Value, GitCommandFailed>) => {
  return Effect.flatMap(readWorld(world, read), Effect.fromResult);
};

/**
 * git over the world: the checkout is on the world's commit, its history the world's (each commit with its files in
 * the world's trees; the root it is given is the world's checkout), and a pushed branch holds the checkout as it was
 * pushed.
 */
export const fakeGit = (world: FakeWorld): GitPort => {
  return {
    changedPaths: (_root, commit) => {
      return readHistory(world, changedPaths(commit));
    },
    fileAt: (_root, revision, path) => {
      return readHistory(world, fileAt(revision, path));
    },
    head: readWorld(world, Struct.get('commit')),
    mergeBase: (_root, revision) => {
      return readHistory(world, mergeBase(revision));
    },
    nearestTag: (_root, pattern) => {
      return readWorld(world, nearestTag(pattern));
    },
    pushBranch: (name, message) => {
      return writeWorld(world, pushBranch(name, message));
    },
    tagsSince: (pattern, since) => {
      return readHistory(world, tagsSince(pattern, since));
    },
  };
};

/**
 * A run's report before it reported anything.
 */
const EMPTY_REPORT: RunnerReport = {
  annotations: [],
  notices: [],
  outputs: {},
  summary: '',
};

/**
 * The world with one run's report changed.
 */
const reported = (run: string, change: (current: RunnerReport) => RunnerReport) => {
  return (state: World) => {
    const current = Option.getOrElse(Record.get(state.reports, run), Function.constant(EMPTY_REPORT));

    return Struct.assign(state, {
      reports: Record.set(state.reports, run, change(current)),
    });
  };
};

/**
 * The runner of one run over the world: its notices, annotations, outputs and summary go to the world's report of that run.
 * Reports are not writes: a run is never cut off by one.
 */
export const fakeRunner = (world: FakeWorld, run: string) => {
  return reportingRunner((change) => {
    return Ref.update(world.state, reported(run, change));
  });
};

/**
 * Operations of the fakes a case replaces, such as a probe that reads stale.
 */
export interface PortOverrides {
  readonly git?: Partial<GitPort>;
  readonly github?: Partial<GitHubPort>;
  readonly npm?: Partial<NpmPort>;
}

/**
 * A fake's operations with the case's replacements.
 */
const withOverrides = <Port extends object>(port: Port, replaced: Partial<Port> | undefined) => {
  // SAFETY: with `exactOptionalPropertyTypes` a key of `replaced` is either absent or an operation of `Port`'s type, so
  // the merge has every operation of `Port` with its type.
  return Struct.assign(port, replaced ?? {}) as Port;
};

/**
 * Runs an effect with the world's GitHub, npm and git (with the case's overrides), for a case that provides its own
 * runner and Changesets: a command run in-process, or the check over a checkout's own `.changeset/`.
 */
export const withWorldPlatforms = (world: FakeWorld, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.flatMap(worldNpm(world), (npm) => {
      return effect.pipe(
        Effect.provideService(GitHub, GitHub.of(withOverrides(fakeGitHub(world), overrides.github))),
        Effect.provideService(Npm, Npm.of(withOverrides(npm, overrides.npm))),
        Effect.provideService(Git, Git.of(withOverrides(fakeGit(world), overrides.git))),
      );
    });
  };
};

/**
 * Runs an effect as one run against the world: every platform service is the world's fake (with the case's overrides),
 * and the runner reports to the world under the run's name.
 */
export const inWorld = (world: FakeWorld, run: string, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(Effect.provideService(Changesets, Changesets.of(fakeChangesets(world))), Effect.provideService(Runner, fakeRunner(world, run)), withWorldPlatforms(world, overrides));
  };
};
