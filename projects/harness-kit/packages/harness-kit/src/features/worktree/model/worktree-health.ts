import { Array, ByteSize, Function, Option, pipe, String } from 'effect';

import type { CheckoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import type { MissingPackages } from '#src/features/worktree/api/npm-locked-packages.ts';
import type { InstalledModules } from '#src/features/worktree/api/worktree-disk.ts';
import { commandSpan, shellWord, shownName } from '#src/shared/model/printed-text.ts';

/**
 * How many installs the context lists by name; the rest are counted.
 */
const LISTED_MODULES = 10;

/**
 * A size in the largest binary unit below it, with at most one decimal: `9.5 GiB`, `812 KiB`.
 */
const sizeLabel = (size: ByteSize.ByteSize) => {
  return ByteSize.format(size, {
    precision: 1,
    system: 'binary',
  });
};

/**
 * The first characters of a commit, as git abbreviates it.
 */
const short = (commit: string) => {
  return pipe(commit, String.slice(0, 8));
};

/**
 * What an agent whose brief names its base does about a base that is not the main checkout's: nothing. It stands before
 * the command for the other case, since an agent that reads the command first leaves the base it was given.
 */
const GIVEN_BASE = 'If your brief names the base to build from (a branch or a commit), keep it and change nothing here';

/**
 * The session context when the worktree at `root` does not start at the main checkout's HEAD or a descendant of it: a
 * worktree an agent starts in can sit at an older commit than the session's branch, which only the main checkout holds
 * checked out. It names the base a brief gives first, and the command only for a worktree meant for the session tip.
 */
export const staleBaseContext = (root: string, { behind, head, mainHead, mainRoot }: CheckoutBase) => {
  const where = `This worktree (${shownName(root)}) is at ${short(head)}, which is neither the HEAD of the main checkout (${shownName(mainRoot)}, ${short(mainHead)}) nor a descendant of it`;

  if (behind) {
    const forward = Option.match(shellWord(root), {
      onNone: () => {
        return `in it, run ${commandSpan(`git merge --ff-only ${mainHead}`)}`;
      },
      onSome: (word) => {
        return `run ${commandSpan(`git -C ${word} merge --ff-only ${mainHead}`)}`;
      },
    });

    return Array.join(
      [
        `${where}: it is behind the main checkout, so it may lack files and packages the task names.`,
        `${GIVEN_BASE}: a fast-forward would pull in the work that base leaves out.`,
        `Only if the worktree is meant to build on the session tip, check the base before installing dependencies here: ${forward}, which fast-forwards a clean worktree (the session's branch cannot be checked out here while the main checkout holds it, and \`git reset --hard\` may be refused).`,
      ],
      ' ',
    );
  }

  return Array.join(
    [
      `${where}: it has diverged from the main checkout, so it may lack files and packages the task names.`,
      `${GIVEN_BASE}.`,
      `Only if the worktree is meant to build on the session tip: a fast-forward does not reach it, so rebase its commits onto that commit (${mainHead}).`,
    ],
    ' ',
  );
};

/**
 * One installed `node_modules` as a list entry: its path and its size when known.
 */
const describeModules = ({ path, size }: InstalledModules) => {
  const shown = shownName(path);

  return Option.match(size, {
    onNone: Function.constant(shown),
    onSome: (measured) => {
      return `${shown} (${sizeLabel(measured)})`;
    },
  });
};

/**
 * The sentence that lists the other worktrees' installs, the first {@link LISTED_MODULES} by name.
 */
const installsSentence = (modules: readonly InstalledModules[]) => {
  if (Array.isReadonlyArrayEmpty(modules)) {
    return 'No other worktree holds a node_modules.';
  }

  const listed = Array.take(modules, LISTED_MODULES);
  const others = modules.length - listed.length;
  const more = others > 0 ? `, and ${others} more` : '';

  return `${modules.length} other worktree install(s) hold a node_modules: ${Array.join(Array.map(listed, describeModules), ', ')}${more}.`;
};

/**
 * How the installs' files are freed: for a package manager that hard-links them from its
 * store (`storePrune`), only once the store lets go of what no install uses any more.
 */
const cleanupSentence = (storePrune: Option.Option<string>) => {
  const removal = 'Free space by removing the `node_modules` of worktrees that are finished (`rm -rf <worktree>/node_modules`), or the worktrees themselves (`git worktree remove --force <worktree>`, then `git worktree prune`)';

  return Option.match(storePrune, {
    onNone: () => {
      return `${removal}.`;
    },
    onSome: (prune) => {
      return `${removal}, then \`${prune}\`: the sizes count the files the package manager hard-links from its store, which only that frees.`;
    },
  });
};

/**
 * The session context when the disk of the checkout at `root` has less free space than the
 * limit: the free space, the other worktrees' installs (`modules`) with their sizes, and how to
 * clear them under the project's package manager (`storePrune`, see `ProjectPackageManager`). A
 * failed install or tests that fail at random are what a full disk looks like.
 */
export const lowDiskContext = (root: string, free: ByteSize.ByteSize, { modules, storePrune }: { readonly modules: readonly InstalledModules[]; readonly storePrune: Option.Option<string> }) => {
  return Array.join([`Only ${sizeLabel(free)} are free on the disk of ${shownName(root)}; an install in a worktree fails with a bare "Disk full" and gates that run meanwhile fail tests at random.`, installsSentence(modules), cleanupSentence(storePrune)], ' ');
};

/**
 * The session context when the worktree checks could not finish.
 */
export const uncheckedWorktreeContext = (root: string, reason: string) => {
  return `Could not check the base commit, the free disk space and the install of ${shownName(root)} (${reason}). If it is a git worktree, compare its HEAD with the main checkout's, and check \`df -h\`, before installing dependencies in it.`;
};

/**
 * How many missing packages the context names; the rest are counted.
 */
const LISTED_PACKAGES = 5;

/**
 * The session context when the `node_modules` of the checkout at `root` lacks packages its lockfile asks for: an
 * install that was killed (out of memory, in a worktree agent) leaves packages without their `package.json` while its
 * log looks finished, and a type check then passes against the half install while tests fail with
 * `ERR_MODULE_NOT_FOUND`. It says to run the project's install (`install`) again.
 */
export const halfInstalledContext = (root: string, { locked, missing }: MissingPackages, install: string) => {
  const listed = Array.map(Array.take(missing, LISTED_PACKAGES), shownName);
  const others = missing.length - listed.length;
  const more = others > 0 ? `, and ${others} more` : '';

  return `${shownName(root)}/node_modules is half installed: ${missing.length} of the ${locked} packages its lockfile asks for lack their package.json (${Array.join(listed, ', ')}${more}), which an install killed half-way leaves (out of memory, in a worktree), though its log may look finished; run \`${install}\` again before typechecking or testing, since both can pass or fail misleadingly against it.`;
};
