import { Array, Option, Schema } from 'effect';

/**
 * The branch that the others are merged into.
 */
export const DEFAULT_BRANCH = 'main';

/**
 * A branch of the repository, with the commit it stands on.
 */
export const BranchSchema = Schema.Struct({
  commit: Schema.String,
  name: Schema.String,
});

/**
 * A branch of the repository.
 */
export type Branch = typeof BranchSchema.Type;

/**
 * A pull request between two branches of the repository: `commit` is the last
 * one it held, which for a merged one is the last that was merged.
 */
export const BranchPullRequestSchema = Schema.Struct({
  base: Schema.String,
  commit: Schema.String,
  head: Schema.String,
  isMerged: Schema.Boolean,
  isOpen: Schema.Boolean,
  number: Schema.Int,
});

/**
 * A pull request between two branches of the repository.
 */
type BranchPullRequest = typeof BranchPullRequestSchema.Type;

/**
 * A branch that was merged into the default one, with the pull request that
 * merged it, and why it stays, none where nothing would be lost with it.
 */
interface MergedBranch {
  readonly branch: Branch;
  readonly keptFor: Option.Option<string>;
  readonly pullRequest: number;
}

/**
 * Why a merged branch stays: an open pull request comes from it or goes into it, which GitHub would close, or it holds
 * commits that no pull request brought into the default branch.
 */
const reasonToKeep = (branch: Branch, merged: readonly BranchPullRequest[], pullRequests: readonly BranchPullRequest[]) => {
  const open = Array.findFirst(pullRequests, ({ base, head, isOpen }) => {
    return isOpen && Array.contains([base, head], branch.name);
  });

  if (Option.isSome(open)) {
    return Option.some(`pull request #${open.value.number} is open on it`);
  }

  const isWhole = Array.some(merged, ({ commit }) => {
    return commit === branch.commit;
  });

  if (isWhole) {
    return Option.none();
  }

  return Option.some('it holds commits that were not merged');
};

/**
 * A branch as merged, none where no pull request brought it into the default branch. The commits do not tell: a squash
 * leaves them out of the default branch, and a branch just begun has none of its own, as a merged one would.
 */
const asMerged = (branch: Branch, pullRequests: readonly BranchPullRequest[]) => {
  const landed = Array.filter(pullRequests, ({ base, isMerged }) => {
    return isMerged && base === DEFAULT_BRANCH;
  });

  const merged = Array.filter(landed, ({ head }) => {
    return head === branch.name;
  });

  // GitHub lists the newest first.
  return Option.map(Array.head(merged), ({ number }): MergedBranch => {
    return {
      branch,
      keptFor: reasonToKeep(branch, merged, pullRequests),
      pullRequest: number,
    };
  });
};

/**
 * The branches that were merged into the default one, each with whether and why it stays.
 */
export const mergedBranches = (branches: readonly Branch[], pullRequests: readonly BranchPullRequest[]): readonly MergedBranch[] => {
  const others = Array.filter(branches, ({ name }) => {
    return name !== DEFAULT_BRANCH;
  });

  return Array.getSomes(
    Array.map(others, (branch) => {
      return asMerged(branch, pullRequests);
    }),
  );
};

/**
 * A merged branch as the command prints it: its name, the pull request that merged it, and why it stays where it does.
 */
export const branchLine = ({ branch, keptFor, pullRequest }: MergedBranch, isDeleted: boolean) => {
  const merged = `${branch.name} (merged by #${pullRequest})`;

  if (Option.isSome(keptFor)) {
    return `${merged}: kept, ${keptFor.value}`;
  }

  if (isDeleted) {
    return `${merged}: deleted`;
  }

  return `${merged}: can go`;
};
