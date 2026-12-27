import { Array, Effect, Equal, flow, Function, Option, Order, pipe, Predicate, Record, Result, String, Struct, Tuple } from 'effect';

import type { GitPort } from '#src/shared/api/git.ts';
import { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import { type FakeWorld, leaves, readWorld, type World, type WorldBranch, writeWorld } from '#tests/helpers/fake-world.ts';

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
 * The paths whose text differs between two commits' trees, a file only one holds included.
 */
const treeDifference = (state: World, from: string, to: string) => {
  const before = treeOf(state, from);
  const after = treeOf(state, to);

  return Array.filter(Array.dedupe([...Record.keys(before), ...Record.keys(after)]), (path) => {
    return !Equal.equals(Record.get(before, path), Record.get(after, path));
  });
};

/**
 * The paths whose text differs between a commit and the checked-out one, a file only one holds included.
 */
const changedPaths = (commit: string) => {
  return (state: World) => {
    return Result.map(requireCommit(state, commit), (from) => {
      return treeDifference(state, from, state.commit);
    });
  };
};

/**
 * Where a commit of the world's history since the given one, up to the checked-out one, adds a file (it holds the file
 * and the commit before it does not), the paths that differ between the given commit and the newest such commit.
 */
const addedWith = (since: string, path: string) => {
  return (state: World) => {
    return Result.map(requireCommit(state, since), (from) => {
      const fromHead = reaches(state, state.commit);
      const fromSince = reaches(state, from);

      const newer = Array.filter(state.history, (commit) => {
        return fromHead(commit) && !fromSince(commit);
      });

      const adding = Array.filter(newer, (commit) => {
        const before = pipe(
          placeOf(state, commit),
          Option.flatMap((place) => {
            return Array.get(state.history, place - 1);
          }),
          Option.getOrElse(Function.constant('')),
        );

        return Record.has(treeOf(state, commit), path) && !Record.has(treeOf(state, before), path);
      });

      return Option.map(Array.last(adding), (commit) => {
        return treeDifference(state, from, commit);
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
      Result.succeed,
    );
  };
};

/**
 * The world's checkout as it stands.
 */
const checkoutOf = ({ commit, workingTree }: World) => {
  return Struct.assign(workingTree, {
    commit,
  });
};

/**
 * The files of the checked-out commit that nothing changed since.
 */
const unchangedFiles = (state: World) => {
  return Array.difference(Record.keys(treeOf(state, state.commit)), state.workingTree.changed);
};

/**
 * Nothing in the world's checkout folder, or where the world names none; the failure git gives outside a checkout in
 * any other folder.
 */
const requireCheckout = (state: World, root: string): Result.Result<void, GitCommandFailed> => {
  if (Option.exists(state.checkoutRoot, Predicate.not(Equal.equals(root)))) {
    return Result.fail(
      GitCommandFailed.make({
        fix: 'Run release-kit in a git checkout of the repository.',
        message: `${root} is not a git checkout.`,
      }),
    );
  }

  return Result.void;
};

/**
 * A read of the world's git history in a folder, failing as git does: outside the checkout, and as the read says.
 */
const readHistoryIn = <Value>(world: FakeWorld, root: string, read: (state: World) => Result.Result<Value, GitCommandFailed>) => {
  return Effect.flatMap(
    readWorld(world, (state) => {
      return Result.flatMap(requireCheckout(state, root), () => {
        return read(state);
      });
    }),
    Effect.fromResult,
  );
};

/**
 * A read of the world's checkout as it stands, by the checkout's root.
 */
const checkoutRead = <Value>(world: FakeWorld, read: (state: World) => Value) => {
  return (root: string) => {
    return readHistoryIn(world, root, flow(read, Result.succeed));
  };
};

/**
 * git over the world: the checkout is on the world's commit, in the world's checkout folder where it names one, its
 * history the world's (each commit with its files in the world's trees), and a pushed branch holds the checkout as it
 * was pushed.
 */
export const fakeGit = (world: FakeWorld): GitPort => {
  return {
    addedWith: (root, since, path) => {
      return readHistoryIn(world, root, addedWith(since, path));
    },
    changedPaths: (root, commit) => {
      return readHistoryIn(world, root, changedPaths(commit));
    },
    fileAt: (root, revision, path) => {
      return readHistoryIn(world, root, fileAt(revision, path));
    },
    head: readWorld(world, Struct.get('commit')),
    mergeBase: (root, revision) => {
      return readHistoryIn(world, root, mergeBase(revision));
    },
    nearestTag: (root, pattern) => {
      return readHistoryIn(world, root, nearestTag(pattern));
    },
    pushBranch: (name, message) => {
      return writeWorld(world, pushBranch(name, message));
    },
    tagsSince: (pattern, since) => {
      return Effect.flatMap(readWorld(world, tagsSince(pattern, since)), Effect.fromResult);
    },
    unchangedFiles: checkoutRead(world, unchangedFiles),
    workingTree: checkoutRead(world, checkoutOf),
  };
};
