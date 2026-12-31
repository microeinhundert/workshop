import { Array, Boolean, Console, Effect, FileSystem, Function, HashMap, Option, Path } from 'effect';

import { type Changes, changesSince } from '#src/features/comments/lib/comment-changes.ts';
import type { LineRange } from '#src/features/comments/model/changed-lines.ts';
import { CommentFilesUnnamed, CommentFindingsReported } from '#src/features/comments/model/comment-failures.ts';
import { type CommentFinding, findingAmong } from '#src/features/comments/model/comment-finding.ts';
import { findingsOf, listedFindings } from '#src/features/comments/model/comment-findings.ts';
import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { allFindings, type CheckedFile, failureMessage, findingLines, layoutHolds, withLayoutAlone } from '#src/features/comments/model/comment-report.ts';
import { missingDocument, namedDocuments } from '#src/features/comments/model/document-paths.ts';
import { namedSources, stageSources } from '#src/features/sources/lib/named-sources.ts';
import { readSource, type SourceFile, writeSource } from '#src/features/sources/lib/source-files.ts';
import { repositoryFolder } from '#src/features/sources/lib/source-git.ts';
import { sourceOf, type SourceText } from '#src/features/sources/model/source-text.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * What a check of comments is asked for.
 */
interface CommentCheck {
  /**
   * The files and folders to check, the whole source where there is none.
   */
  readonly names: readonly string[];
  readonly root: string;
  /**
   * Whether a check of the whole source lists what it finds and fails
   * on it, as a check of named files does, instead of on the layout alone.
   */
  readonly shouldFailOnWholeSource: boolean;
  readonly shouldFix: boolean;
  /**
   * The commit since which the lines checked have changed; every line is checked where there is none.
   */
  readonly since: Option.Option<string>;
}

/**
 * A file of the stage read, and the lines of it that are checked, all of them where there is none.
 */
interface ReadFile extends SourceFile {
  readonly changes: Option.Option<readonly LineRange[]>;
}

/**
 * Reads a file of the stage with the lines of it that are checked.
 */
const readFile = (root: string, changes: Option.Option<Changes>) => {
  return Effect.fnUntraced(function* (file: string) {
    const source = yield* readSource(root)(file);

    const read: ReadFile = {
      ...source,
      changes: Option.map(changes, (since) => {
        return Option.getOrElse(HashMap.get(since, file), Array.empty<LineRange>);
      }),
    };

    return read;
  });
};

/**
 * Findings as they concern the lines checked, all of them where every line is.
 */
const toldAmong = (findings: readonly CommentFinding[], changes: ReadFile['changes']) => {
  return Option.match(changes, {
    onNone: Function.constant(findings),
    onSome: (lines) => {
      return Array.getSomes(Array.map(findings, findingAmong(lines)));
    },
  });
};

/**
 * Lays out the comments of a file whose layout is told to be wrong on the lines checked,
 * each of them whole, writes it and prints its name where that changes it. A file whose
 * text does not encode back to its bytes is left as it is, and that is printed.
 */
const fixFile = Effect.fnUntraced(function* (read: ReadFile) {
  const { changes, file, held } = read;
  const source = sourceOf(file, held.text);

  const starts = Array.flatMap(toldAmong(findingsOf(source), changes), ({ fixable }) => {
    return Array.map(Option.toArray(fixable), ({ first }) => {
      return first;
    });
  });

  const fixed = fixedText(source, ({ line }) => {
    return Array.contains(starts, line);
  });

  if (fixed === held.text) {
    return;
  }

  if (!held.isFaithful) {
    return yield* Console.log(`left ${file} as it is: it is not UTF-8, so writing its comments would change its other bytes`);
  }

  yield* writeSource(read, fixed);
  yield* Console.log(`fixed ${file}`);
});

/**
 * Lays out the comments of files, one after the other, where the check is asked to.
 */
const fixFiles = Effect.fnUntraced(function* ({ root, shouldFix }: CommentCheck, files: readonly string[], changes: Option.Option<Changes>) {
  if (!shouldFix) {
    return;
  }

  yield* Effect.forEach(
    files,
    (file) => {
      return Effect.flatMap(readFile(root, changes)(file), fixFile);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The paths of documents in the comments of a file that the repository does not hold.
 */
const missingDocuments = Effect.fnUntraced(function* (repository: string, source: SourceText) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const missing = yield* Effect.filter(
    namedDocuments(source),
    (document) => {
      return Effect.map(fileSystem.exists(path.join(repository, document.path)), Boolean.not);
    },
    {
      concurrency: 1,
    },
  );

  return Array.map(missing, missingDocument);
});

/**
 * What is wrong in a file on the lines checked.
 */
const checkedFile = (repository: string) => {
  return Effect.fnUntraced(function* ({ changes, file, held }: ReadFile) {
    const source = sourceOf(file, held.text);
    const missing = yield* missingDocuments(repository, source);
    const findings = Array.appendAll(findingsOf(source), missing);

    // A finding may be told at a later line of its comment, one that has changed, so they are ordered after that.
    const checked: CheckedFile = {
      file,
      findings: listedFindings(toldAmong(findings, changes)),
    };

    return checked;
  });
};

/**
 * What is wrong in each of some files on the lines checked.
 */
const checkedFiles = Effect.fnUntraced(function* ({ root }: CommentCheck, files: readonly string[], changes: Option.Option<Changes>) {
  const repository = yield* repositoryFolder(root);

  return yield* Effect.forEach(
    files,
    (file) => {
      return Effect.flatMap(readFile(root, changes)(file), checkedFile(repository));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The lines changed since the commit a check is given, none for a check of every line.
 */
const changesOf = ({ root, since }: CommentCheck) => {
  return Effect.transposeOption(
    Option.map(since, (base) => {
      return changesSince(root, base);
    }),
  );
};

/**
 * Prints lines in their order.
 */
const printLines = Effect.fnUntraced(function* (lines: readonly string[]) {
  yield* Effect.forEach(
    lines,
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Lists what is wrong in the files checked and fails with `CommentFindingsReported`.
 */
const failOn = Effect.fnUntraced(function* (files: readonly CheckedFile[], since: Option.Option<string>) {
  yield* printLines(findingLines(files));

  const fixArguments = Option.match(since, {
    onNone: Function.constant('<files>'),
    onSome: (base) => {
      return `--since ${base}`;
    },
  });

  return yield* CommentFindingsReported.make({
    count: allFindings(files).length,
    message: failureMessage(files, fixArguments),
  });
});

/**
 * Says what is wrong in the files checked, or that nothing is, and fails on it. Of the whole source
 * it fails on the layout alone and names the command for the rest, unless the whole source is held to every rule.
 */
const reportFiles = Effect.fnUntraced(function* (files: readonly CheckedFile[], { names, shouldFailOnWholeSource, since }: CommentCheck) {
  const findings = allFindings(files);
  const isWhole = Array.isReadonlyArrayEmpty(names) && Option.isNone(since);

  if (Array.isReadonlyArrayEmpty(findings)) {
    return yield* Console.log(`comments: nothing wrong in ${counted(files.length, 'file')}`);
  }

  if (isWhole && !shouldFailOnWholeSource) {
    const unbalanced = withLayoutAlone(files);

    return yield* Array.isReadonlyArrayEmpty(allFindings(unbalanced)) ? Console.log(layoutHolds(files)) : failOn(unbalanced, since);
  }

  return yield* failOn(files, since);
});

/**
 * What a check says that has no file to read.
 */
const nothingToCheck = ({ since }: CommentCheck) => {
  return Option.match(since, {
    onNone: Function.constant('comments: none of the files is C++, C# or HLSL of Source/ or Shaders/'),
    onSome: (base) => {
      return `comments: no C++, C# or HLSL of Source/ or Shaders/ has changed since ${base}`;
    },
  });
};

/**
 * The files a check reads: those its names name, or the whole source,
 * and of these the ones that have changed where it is given a commit.
 */
const filesOf = Effect.fnUntraced(function* ({ names, root }: CommentCheck, changes: Option.Option<Changes>) {
  const files = yield* Array.isReadonlyArrayEmpty(names) ? stageSources(root) : namedSources(root, names);

  return Option.match(changes, {
    onNone: Function.constant(files),
    onSome: (since) => {
      return Array.filter(files, (file) => {
        return HashMap.has(since, file);
      });
    },
  });
});

/**
 * Checks the comments of the stage's C++, C# and HLSL against the rules of
 * `projects/perihelion/CONVENTIONS.md#comments`: of the files and folders named or the lines changed since a commit,
 * on whose findings it fails with `CommentFindingsReported`, or of the whole source. With `shouldFix`, first lays
 * out the comments, the form and the width alone, and reports what is left; that fails with `CommentFilesUnnamed`
 * where neither a file nor a commit is given, so the whole source is never rewritten by a forgotten name.
 */
export const checkComments = Effect.fn('checkComments')(function* (check: CommentCheck) {
  if (check.shouldFix && Array.isReadonlyArrayEmpty(check.names) && Option.isNone(check.since)) {
    return yield* CommentFilesUnnamed.make({
      message: 'comments: name the files --fix writes, or the folders for all of them: `npm run -s comments -- --fix Source Shaders`.',
    });
  }

  const changes = yield* changesOf(check);
  const files = yield* filesOf(check, changes);

  if (Array.isReadonlyArrayEmpty(files)) {
    return yield* Console.log(nothingToCheck(check));
  }

  yield* fixFiles(check, files, changes);

  // A fix moves the lines below it, so git is asked again where they are.
  const checkedLines = check.shouldFix ? yield* changesOf(check) : changes;
  const checked = yield* checkedFiles(check, files, checkedLines);

  return yield* reportFiles(checked, check);
});
