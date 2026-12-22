import { Array, Console, Effect, FileSystem, Path, String } from 'effect';

import { namedSources, SOURCE_FOLDERS } from '#src/features/comments/lib/comment-sources.ts';
import { CommentFilesUnnamed, CommentFindingsReported } from '#src/features/comments/model/comment-failures.ts';
import { findingsOf } from '#src/features/comments/model/comment-findings.ts';
import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { allFindings, type CheckedFile, failureMessage, findingLines, summaryLines } from '#src/features/comments/model/comment-report.ts';
import { type FileText, fileText } from '#src/features/comments/model/file-text.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';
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
   * Whether a check of the whole source lists what it finds and fails on it, as a check of named files does, instead of
   * counting it.
   */
  readonly shouldFailOnWholeSource: boolean;
  readonly shouldFix: boolean;
}

/**
 * Lays out the comments of a file, writes it and prints its name where that changes it: the text it holds now. A file
 * whose text does not encode back to its bytes is left as it is, and that is printed.
 */
const fixFile = Effect.fnUntraced(function* (place: string, file: string, { isFaithful, mark, text }: FileText) {
  const fileSystem = yield* FileSystem.FileSystem;
  const fixed = fixedText(sourceOf(file, text));

  if (fixed === text) {
    return text;
  }

  if (!isFaithful) {
    yield* Console.log(`left ${file} as it is: it is not UTF-8, so writing its comments would change its other bytes`);

    return text;
  }

  yield* fileSystem.writeFileString(place, String.concat(mark, fixed));
  yield* Console.log(`fixed ${file}`);

  return fixed;
});

/**
 * Checks a file, once its comments are laid out where that is asked for.
 */
const checkFile = ({ root, shouldFix }: CommentCheck) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const place = path.join(root, file);
    const bytes = yield* fileSystem.readFile(place);
    const held = fileText(bytes);
    const text = shouldFix ? yield* fixFile(place, file, held) : held.text;

    const checked: CheckedFile = {
      file,
      findings: findingsOf(sourceOf(file, text)),
    };

    return checked;
  });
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
 * Says what is wrong in the files checked, or that nothing is: lists it and fails with `CommentFindingsReported`, or
 * counts it where the check only reports.
 */
const reportFiles = Effect.fnUntraced(function* (files: readonly CheckedFile[], shouldFail: boolean) {
  const findings = allFindings(files);

  if (Array.isReadonlyArrayEmpty(findings)) {
    return yield* Console.log(`comments: nothing wrong in ${counted(files.length, 'file')}`);
  }

  if (!shouldFail) {
    return yield* printLines(summaryLines(files));
  }

  yield* printLines(findingLines(files));

  return yield* CommentFindingsReported.make({
    count: findings.length,
    message: failureMessage(files),
  });
});

/**
 * Checks the comments of the stage's C++, C# and HLSL against the rules of
 * `projects/perihelion/CONVENTIONS.md#comments`: of the files and folders named, on whose findings it fails with
 * `CommentFindingsReported`, or of the whole source. With `shouldFix`, first lays out the comments of the files named,
 * the form and the width alone, and reports what is left; that fails with `CommentFilesUnnamed` where none is named, so
 * the whole source is never rewritten by a forgotten name.
 */
export const checkComments = Effect.fn('checkComments')(function* (check: CommentCheck) {
  const isWhole = Array.isReadonlyArrayEmpty(check.names);

  if (isWhole && check.shouldFix) {
    return yield* CommentFilesUnnamed.make({
      message: 'comments: name the files --fix writes, or the folders for all of them: `npm run -s comments -- --fix Source Shaders`.',
    });
  }

  const files = yield* namedSources(check.root, isWhole ? SOURCE_FOLDERS : check.names);

  if (Array.isReadonlyArrayEmpty(files)) {
    return yield* Console.log('comments: none of the files is C++, C# or HLSL of Source/ or Shaders/');
  }

  const checked = yield* Effect.forEach(files, checkFile(check), {
    concurrency: 1,
  });

  return yield* reportFiles(checked, check.shouldFailOnWholeSource || !isWhole);
});
