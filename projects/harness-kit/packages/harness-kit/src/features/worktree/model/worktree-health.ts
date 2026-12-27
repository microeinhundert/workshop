// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, ByteSize, Duration, Function, Option, pipe, Predicate, Schema, SchemaTransformation, String } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import type { CheckoutBase } from '#src/features/worktree/api/checkout-heads.ts';
import type { MissingPackages } from '#src/features/worktree/api/npm-locked-packages.ts';
import type { InstalledModules } from '#src/features/worktree/api/worktree-disk.ts';
import { commandSpan, shellWord, shownName } from '#src/shared/model/printed-text.ts';

/**
 * A positive whole number of milliseconds, as a configuration writes a duration.
 */
const MillisSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The free space below which the disk counts as low: a size of at least one byte, as a configuration writes it with
 * its unit (`"10 GiB"`), read as `Schema.ByteSizeFromString` reads it. The written text carries the description, since
 * the JSON Schema is of the text.
 */
const LowDiskSchema = Schema.NonEmptyString.annotate({
  description: 'The free space below which the disk counts as low, a size with its unit such as `"1.5 GB"`; `"10 GiB"` when absent.',
  examples: ['10 GiB'],
}).pipe(
  Schema.decodeTo(Schema.ByteSize, SchemaTransformation.byteSizeFromString),
  Schema.check(
    Schema.makeFilter(Predicate.not(ByteSize.isZero), {
      expected: 'a size of at least one byte',
    }),
  ),
);

/**
 * The options of the worktree-health Policy, as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const WorktreeHealthOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    MillisSchema.annotate({
      description: 'How long the whole check may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
  lowDisk: Schema.optionalKey(LowDiskSchema),
  measureMillis: Schema.optionalKey(
    MillisSchema.annotate({
      description: "How long measuring the other worktrees' `node_modules` with `du` may take, in milliseconds, before they are listed without sizes (4000 when absent).",
    }),
  ),
  worktreesFolder: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The folder below the main checkout where worktrees are made, searched beside the worktrees git registers; `.claude/worktrees` when absent.',
      examples: ['tmp/worktrees'],
    }),
  ),
});

/**
 * The options of the worktree-health Policy.
 */
export type WorktreeHealthOptions = typeof WorktreeHealthOptionsSchema.Type;

/**
 * The options of the worktree-health Policy as a configuration writes them, the low-disk limit as text.
 */
export type WrittenWorktreeHealthOptions = typeof WorktreeHealthOptionsSchema.Encoded;

/**
 * The worktree-health options with their defaults filled in.
 */
export interface WorktreeHealthSettings {
  readonly deadline: Duration.Duration;
  readonly lowDisk: ByteSize.ByteSize;
  readonly measureTimeout: Duration.Duration;
  readonly worktreesFolder: string;
}

/**
 * The free space below which the disk counts as low when the options name none.
 */
const DEFAULT_LOW_DISK = ByteSize.gibibytes(10);

/**
 * How long measuring the installs may take when the options name no time.
 */
const DEFAULT_MEASURE_TIMEOUT = Duration.millis(4000);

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
    lowDisk: options.lowDisk ?? DEFAULT_LOW_DISK,
    measureTimeout: pipe(
      Option.fromUndefinedOr(options.measureMillis),
      Option.match({
        onNone: Function.constant(DEFAULT_MEASURE_TIMEOUT),
        onSome: Duration.millis,
      }),
    ),
    worktreesFolder: options.worktreesFolder ?? DEFAULT_WORKTREES_FOLDER,
  };
};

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
 * The session context when the worktree at `root` does not start at the main checkout's HEAD or a descendant of it: a
 * worktree an agent starts in can sit at an older commit than the session's branch, which only the main checkout holds
 * checked out.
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
        `If it is meant to build on the session tip, check the base before installing dependencies here: ${forward}, which fast-forwards a clean worktree (the session's branch cannot be checked out here while the main checkout holds it, and \`git reset --hard\` may be refused).`,
        'An agent given an older base on purpose, to build from a fixed commit while other work lands on the branch, keeps it: a fast-forward would pull in that work.',
      ],
      ' ',
    );
  }

  return Array.join(
    [
      `${where}: it has diverged from the main checkout, so it may lack files and packages the task names.`,
      `A fast-forward does not reach it: if the worktree is meant to build on the session tip, rebase its commits onto that commit (${mainHead}). An agent given its base on purpose keeps it.`,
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
 * (`storePrune`, see `ProjectPackageManager`). A failed install or tests that fail at random are what a full disk looks
 * like.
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
