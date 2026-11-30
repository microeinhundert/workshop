import { Array, Function, Option, pipe, String } from 'effect';

import type { CheckoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import type { InstalledModules } from '#src/features/worktree/api/worktree-disk.ts';

/**
 * Free space below which the session start reports the disk, in kilobytes: 10 GiB, about five `npm ci` of a worktree.
 */
export const LOW_DISK_KILOBYTES = 10 * 1024 * 1024;

/**
 * How many installs the context lists by name; the rest are counted.
 */
const LISTED_MODULES = 10;

/**
 * A size in kilobytes as gigabytes with one decimal.
 */
const gigabytes = (kilobytes: number) => {
  return `${(kilobytes / 1024 / 1024).toFixed(1)} GB`;
};

/**
 * The first characters of a commit, as git abbreviates it.
 */
const short = (commit: string) => {
  return pipe(commit, String.slice(0, 8));
};

/**
 * The session context when the worktree at `root` does not start at the main checkout's HEAD or a descendant of it: a
 * worktree an agent starts in can sit at an older commit than the session's branch, which only the main checkout holds
 * checked out.
 */
export const staleBaseContext = (root: string, { head, mainHead, mainRoot }: CheckoutBase) => {
  return Array.join(
    [
      `This worktree (${root}) is at ${short(head)}, which is neither the HEAD of the main checkout (${mainRoot}, ${short(mainHead)}) nor a descendant of it, so it may lack files and packages the task names.`,
      `Check the base before running \`npm ci\` here: run \`git -C ${root} merge --ff-only ${mainHead}\`, which fast-forwards a clean worktree (the session's branch cannot be checked out here while the main checkout holds it, and \`git reset --hard\` may be refused).`,
      'When it is not a fast-forward, the worktree has commits of its own: rebase them onto that commit instead.',
    ],
    ' ',
  );
};

/**
 * One installed `node_modules` as a list entry: its path and its size when known.
 */
const describeModules = ({ kilobytes, path }: InstalledModules) => {
  return Option.match(kilobytes, {
    onNone: Function.constant(path),
    onSome: (size) => {
      return `${path} (${gigabytes(size)})`;
    },
  });
};

/**
 * The session context when the disk of the checkout at `root` has less than {@link LOW_DISK_KILOBYTES} free: the free
 * space, the worktrees' installs with their sizes, and how to clear them. A failed `npm ci` or tests that fail at random
 * are what a full disk looks like.
 */
export const lowDiskContext = (root: string, freeKilobytes: number, modules: readonly InstalledModules[]) => {
  const listed = Array.take(modules, LISTED_MODULES);
  const others = modules.length - listed.length;

  const installs = Array.isReadonlyArrayEmpty(modules)
    ? 'No worktree below .claude/worktrees holds a node_modules.'
    : `${modules.length} worktree install(s) below .claude/worktrees hold a node_modules (about 1.8 GB each): ${Array.join(Array.map(listed, describeModules), ', ')}${others > 0 ? `, and ${others} more` : ''}.`;

  return Array.join(
    [
      `Only ${gigabytes(freeKilobytes)} are free on the disk of ${root}; a worktree's \`npm ci\` fails with a bare "Disk full" and gates that run meanwhile fail tests at random.`,
      installs,
      'Free space by removing the `node_modules` of worktrees that are finished (`rm -rf <worktree>/node_modules`), or the worktrees themselves (`git worktree remove --force <worktree>`, then `git worktree prune`).',
    ],
    ' ',
  );
};

/**
 * The session context when the worktree checks could not finish.
 */
export const uncheckedWorktreeContext = (root: string, reason: string) => {
  return `Could not check the base commit and the free disk space of ${root} (${reason}). If it is a git worktree, compare its HEAD with the main checkout's, and check \`df -h\`, before running \`npm ci\` in it.`;
};
