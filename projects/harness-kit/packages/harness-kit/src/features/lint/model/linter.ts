// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, ByteSize, type Option, pipe, Tuple } from 'effect';

import type { FindingReaderName } from '#src/features/lint/model/finding-readers.ts';
import type { FillWord, ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { DIFF_BASE_PLACEHOLDER } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { fillPlaceholder } from '#src/shared/model/placeholder.ts';

/**
 * A linter as the Policy runs it.
 */
export interface Linter extends ProjectTool {
  /**
   * The shape its findings have, none for one whose every line is shown.
   */
  readonly findings: Option.Option<FindingReaderName>;
  /**
   * The exit codes that say it found something, so that any other but 0 says it could not run; none for one of which
   * that is not known, whose every exit code but 0 counts as findings.
   */
  readonly findingsExitCodes: Option.Option<readonly number[]>;
  /**
   * The files that can change its result though it does not take them (a header, its configuration, a build), as globs
   * relative to the folder the Policy works in: once it has passed, a change to one of them runs it again. A file git
   * ignores counts where a glob names it outright (`namedFiles`).
   */
  readonly rerunOn: readonly string[];
}

/**
 * The argument of a linter's command that stands for the changed files it takes, each as an argument of its own.
 */
export const FILES_PLACEHOLDER = '{files}';

/**
 * The files one run of a linter is for, never none.
 */
export type LintedFiles = readonly [string, ...string[]];

/**
 * Whether a linter's command names the files it lints; one that names none lints what it finds in the folder itself.
 */
export const namesFiles = (linter: Linter) => {
  return Array.contains(linter.run, FILES_PLACEHOLDER);
};

/**
 * The start of an argument a tool may read as more than a file: a dash as an option, `@` as a response file, whose
 * content is more arguments, as `tsc` does.
 */
const READ_AS_MORE = /^[-@]/u;

/**
 * A changed file as an argument: its path relative to the folder, one a tool may read as more behind `./`, so that
 * every linter reads it as the file it names.
 */
const fileArgument = (file: string) => {
  if (READ_AS_MORE.test(file)) {
    return `./${file}`;
  }

  return file;
};

/**
 * Fills a word of a linter's command: `{files}` is the given files, each a word of its own, and each `{diff_base}` in
 * any other word is the given commit.
 */
export const fillLinter = (files: LintedFiles, commit: string): FillWord => {
  return (word) => {
    if (word === FILES_PLACEHOLDER) {
      return Array.map(files, fileArgument);
    }

    return pipe(word, fillPlaceholder(DIFF_BASE_PLACEHOLDER, commit), Array.of);
  };
};

/**
 * The most file names one command line takes, which is where `xargs` splits its arguments: well below what macOS (1
 * MiB) and Linux let a program start with, its environment included.
 */
const MAX_NAMES = ByteSize.kibibytes(128);

/**
 * What a file's name takes of a command line, with the NUL that ends it.
 */
const nameSize = (file: string) => {
  return ByteSize.bytes(new TextEncoder().encode(fileArgument(file)).length + 1);
};

/**
 * The batch being filled: which one it is, and what the names in it take.
 */
interface Batch {
  readonly index: number;
  readonly size: ByteSize.ByteSize;
}

/**
 * The batch a file goes into, as the state and as its index: the one being filled, or the next where that is full.
 */
const intoBatch = (batch: Batch, file: string): readonly [Batch, number] => {
  const size = nameSize(file);
  const filled = ByteSize.sum(batch.size, size);

  if (ByteSize.isGreaterThan(filled, MAX_NAMES)) {
    const index = batch.index + 1;

    return [
      {
        index,
        size,
      },
      index,
    ];
  }

  return [
    {
      index: batch.index,
      size: filled,
    },
    batch.index,
  ];
};

/**
 * The files each run of a linter is for: a list too long for one command line in several, in order, and all of them in
 * one for a linter whose command names no file.
 */
export const linterRuns = (linter: Linter, files: LintedFiles): readonly [LintedFiles, ...LintedFiles[]] => {
  if (!namesFiles(linter)) {
    return Array.of(files);
  }

  const start: Batch = {
    index: 0,
    size: ByteSize.zero,
  };

  const [, batches] = Array.mapAccum(files, start, intoBatch);

  return pipe(
    Array.zip(files, batches),
    Array.groupWith((left, right) => {
      return Tuple.get(left, 1) === Tuple.get(right, 1);
    }),
    Array.map(Array.map(Tuple.get(0))),
  );
};
