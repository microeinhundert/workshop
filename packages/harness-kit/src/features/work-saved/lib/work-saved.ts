import { Array, Effect, Option } from 'effect';

import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import { branchStatus } from '#src/features/work-saved/api/branch-status.ts';
import { owedWorkObjection } from '#src/features/work-saved/model/owed-work-message.ts';
import { DEFAULT_PROTECTED_BRANCHES, owedWork, skipMarkers, type WorkSavedOptions } from '#src/features/work-saved/model/work-saved.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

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
 * Whether a touched branch is never judged: a protected branch, or a deploy branch of its repository's project.
 */
const spared = Effect.fnUntraced(function* (touch: Touch, options: WorkSavedOptions) {
  if (matchesAnyGlob(options.protectedBranches ?? DEFAULT_PROTECTED_BRANCHES)(touch.branch)) {
    return true;
  }

  const deploy = yield* deployBranches(touch.root);

  return matchesAnyGlob(deploy)(touch.branch);
});

/**
 * The work a touched branch owes; none when it is spared, gone, in an operation in progress or saved.
 */
const owedBy = Effect.fnUntraced(function* (touch: Touch, options: WorkSavedOptions) {
  if (yield* spared(touch, options)) {
    return Option.none();
  }

  const status = yield* branchStatus(touch, skipMarkers(options));

  return Option.flatMap(status, (found) => {
    return owedWork(found, options);
  });
});

/**
 * The `judge` of the work-saved stop check (P12): every branch the session touched must be committed and pushed, as
 * the options require, except protected and deploy branches and a branch checked out during a merge, rebase,
 * cherry-pick or revert. It objects once per state of the branches that owe work.
 */
export const judgeWorkSaved = (options: WorkSavedOptions) => {
  return Effect.fnUntraced(function* (touches: readonly [Touch, ...Touch[]]) {
    const owed = yield* Effect.forEach(
      Array.dedupe(touches),
      (touch) => {
        return owedBy(touch, options);
      },
      {
        concurrency: 'unbounded',
      },
    );

    const found = Array.getSomes(owed);

    if (!Array.isReadonlyArrayNonEmpty(found)) {
      return Option.none();
    }

    return Option.some(owedWorkObjection(found, options.remote ?? DEFAULT_REMOTE, Array.contains(options.require ?? ['pushed'], 'pushed')));
  });
};
