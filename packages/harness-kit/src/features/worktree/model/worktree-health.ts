import { Array, Duration, Function, Option, pipe, Schema, String } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import type { CheckoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import type { InstalledModules } from '#src/features/worktree/api/worktree-disk.ts';

/**
 * A positive whole number of milliseconds, as a configuration writes a duration.
 */
const MillisSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The options of the worktree-health Policy, as a configuration writes them; each is optional:
 *
 * - `lowDiskGibibytes`: the free space below which the disk counts as low (default 10, about five installs of a
 *   JavaScript workspace).
 * - `measureMillis`: how long measuring the other worktrees' `node_modules` with `du` may take before they are listed
 *   without sizes (default 4000).
 * - `deadlineMillis`: how long the whole check may take before it says why it could not finish (default 6000).
 * - `worktreesFolder`: the folder below the main checkout where worktrees are made, searched for installs beside the
 *   worktrees git registers (default `.claude/worktrees`, where Claude Code makes them).
 */
export const WorktreeHealthOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(MillisSchema),
  lowDiskGibibytes: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(0))),
  measureMillis: Schema.optionalKey(MillisSchema),
  worktreesFolder: Schema.optionalKey(Schema.NonEmptyString),
});

/**
 * The options of the worktree-health Policy.
 */
export type WorktreeHealthOptions = typeof WorktreeHealthOptionsSchema.Type;

/**
 * The worktree-health options with their defaults filled in: the low-disk limit in kilobytes, as `df -Pk` reports
 * free space.
 */
export interface WorktreeHealthSettings {
  readonly deadline: Duration.Duration;
  readonly lowKilobytes: number;
  readonly measureTimeout: Duration.Duration;
  readonly worktreesFolder: string;
}

/**
 * Kilobytes in a gibibyte.
 */
const KILOBYTES_PER_GIBIBYTE = 1024 * 1024;

/**
 * The free space below which the disk counts as low when the options name none, in gibibytes.
 */
const DEFAULT_LOW_DISK_GIBIBYTES = 10;

/**
 * How long measuring the installs may take when the options name no time.
 */
const DEFAULT_MEASURE_MILLIS = 4000;

/**
 * Where worktrees are made when the options name no folder: Claude Code's folder for agents' worktrees.
 */
const DEFAULT_WORKTREES_FOLDER = '.claude/worktrees';

/**
 * The settings for the given options, defaults filled in.
 */
export const worktreeHealthSettings = (options: WorktreeHealthOptions): WorktreeHealthSettings => {
  return {
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    lowKilobytes: (options.lowDiskGibibytes ?? DEFAULT_LOW_DISK_GIBIBYTES) * KILOBYTES_PER_GIBIBYTE,
    measureTimeout: Duration.millis(options.measureMillis ?? DEFAULT_MEASURE_MILLIS),
    worktreesFolder: options.worktreesFolder ?? DEFAULT_WORKTREES_FOLDER,
  };
};

/**
 * How many installs the context lists by name; the rest are counted.
 */
const LISTED_MODULES = 10;

/**
 * A size in kilobytes as gigabytes with one decimal.
 */
const gigabytes = (kilobytes: number) => {
  return `${(kilobytes / KILOBYTES_PER_GIBIBYTE).toFixed(1)} GB`;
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
      `Check the base before installing dependencies here: run \`git -C ${root} merge --ff-only ${mainHead}\`, which fast-forwards a clean worktree (the session's branch cannot be checked out here while the main checkout holds it, and \`git reset --hard\` may be refused).`,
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
 * How the installs' files are freed: for a package manager that hard-links them from its store (`storePrune`), only
 * once the store lets go of what no install uses any more.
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
 * The session context when the disk of the checkout at `root` has less free space than the limit: the free space, the
 * other worktrees' installs (`modules`) with their sizes, and how to clear them under the project's package manager
 * (`storePrune`, see `ProjectPackageManager`). A failed install or tests that fail at random are what a full disk looks like.
 */
export const lowDiskContext = (root: string, freeKilobytes: number, { modules, storePrune }: { readonly modules: readonly InstalledModules[]; readonly storePrune: Option.Option<string> }) => {
  return Array.join([`Only ${gigabytes(freeKilobytes)} are free on the disk of ${root}; an install in a worktree fails with a bare "Disk full" and gates that run meanwhile fail tests at random.`, installsSentence(modules), cleanupSentence(storePrune)], ' ');
};

/**
 * The session context when the worktree checks could not finish.
 */
export const uncheckedWorktreeContext = (root: string, reason: string) => {
  return `Could not check the base commit and the free disk space of ${root} (${reason}). If it is a git worktree, compare its HEAD with the main checkout's, and check \`df -h\`, before installing dependencies in it.`;
};
