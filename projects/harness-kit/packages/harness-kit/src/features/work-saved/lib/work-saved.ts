import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, pipe, Struct } from 'effect';

import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { defaultBranch, sharedBranches } from '#src/features/git/lib/git-facts.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import { branchStatus } from '#src/features/work-saved/api/branch-status.ts';
import { owedWorkObjection } from '#src/features/work-saved/model/owed-work-message.ts';
import { isRequired, skipMarkers, type WorkSavedOptions } from '#src/features/work-saved/model/work-saved-options.ts';
import { owedWork } from '#src/features/work-saved/model/work-saved.ts';

/**
 * The remote a branch is pushed to when the options name none.
 */
const DEFAULT_REMOTE = 'origin';

/**
 * The deploy branches of the project of the repository at a root; none when it resolves to no project.
 */
const deployBranches = Effect.fnUntraced(function* (root: string) {
  const projectResolver = yield* ProjectResolver;
  const project = yield* Effect.option(projectResolver.resolve(root));

  return Option.match(project, {
    onNone: Array.empty<string>,
    onSome: (found) => {
      return found.deployBranches;
    },
  });
});

/**
 * The shared branches of the repository at a root.
 */
interface RepositoryBranches {
  readonly branches: readonly string[];
  readonly root: string;
}

/**
 * The shared branches of the repository at each root the session touched, those the options name, else the
 * default branch of the remote (`<remote>/HEAD`, else `main`), read once per root for a decision.
 */
const sharedBranchesByRoot = Effect.fnUntraced(function* (touches: readonly Touch[], options: WorkSavedOptions) {
  const remote = options.remote ?? DEFAULT_REMOTE;
  const roots = pipe(touches, Array.map(Struct.get('root')), Array.dedupe);

  return yield* Effect.forEach(
    roots,
    Effect.fnUntraced(function* (root) {
      const branches = yield* sharedBranches(Option.fromUndefinedOr(options.protectedBranches), defaultBranch(folderLocation(root), remote));

      const found: RepositoryBranches = {
        branches,
        root,
      };

      return found;
    }),
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The shared branches of the repository at a touched branch's root.
 */
const sharedAt = (shared: readonly RepositoryBranches[], touch: Touch) => {
  return pipe(
    Array.findFirst(shared, ({ root }) => {
      return root === touch.root;
    }),
    Option.map(Struct.get('branches')),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * Whether a touched branch is never judged: a shared branch of its repository, or a deploy branch of its project.
 */
const spared = Effect.fnUntraced(function* (touch: Touch, shared: readonly string[]) {
  if (matchesAnyGlob(shared)(touch.branch)) {
    return true;
  }

  const deploy = yield* deployBranches(touch.root);

  return matchesAnyGlob(deploy)(touch.branch);
});

/**
 * The work a touched branch owes; none when it is spared, gone, in an operation in progress or saved.
 */
const owedBy = Effect.fnUntraced(function* (touch: Touch, shared: readonly string[], options: WorkSavedOptions) {
  if (yield* spared(touch, shared)) {
    return Option.none();
  }

  const status = yield* branchStatus(touch, {
    counted: isRequired(options, 'pushed'),
    markers: skipMarkers(options),
  });

  return Option.flatMap(status, (found) => {
    return owedWork(found, options);
  });
});

/**
 * The `judge` of the work-saved stop check (P12): every branch the session touched must be committed and pushed, as
 * the options require, except shared and deploy branches and a branch checked out during a merge, rebase,
 * cherry-pick or revert. It objects once per state of the branches that owe work.
 */
export const judgeWorkSaved = (options: WorkSavedOptions) => {
  return Effect.fnUntraced(function* (touches: readonly [Touch, ...Touch[]]) {
    const shared = yield* sharedBranchesByRoot(touches, options);

    const owed = yield* Effect.forEach(
      Array.dedupe(touches),
      (touch) => {
        return owedBy(touch, sharedAt(shared, touch), options);
      },
      {
        concurrency: 'unbounded',
      },
    );

    const found = Array.getSomes(owed);

    if (!Array.isReadonlyArrayNonEmpty(found)) {
      return Option.none();
    }

    return Option.some(owedWorkObjection(found, options.remote ?? DEFAULT_REMOTE, isRequired(options, 'pushed')));
  });
};
