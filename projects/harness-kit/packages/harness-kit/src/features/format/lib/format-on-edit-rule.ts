import { absentWhenUnreadable, matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import type { RuleAfterVerdict } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry, ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { writtenSince } from '#src/features/format/api/shell-mark-store.ts';
import { formatWith, rootHolds, skipNote } from '#src/features/format/lib/formatter-run.ts';
import { markWorkingCopy, toolUseOf } from '#src/features/format/lib/shell-marks.ts';
import { formatterOf } from '#src/features/format/model/configured-formatter.ts';
import { formatDeadline, type FormatOnEditOptions, SHELL_WRITES_CONCURRENCY, shellWritesLimit } from '#src/features/format/model/format-on-edit-options.ts';
import type { Formatter } from '#src/features/format/model/formatter.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { folderForFile } from '#src/features/project/lib/call-checkout.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { relativeWithin } from '#src/shared/model/path-containment.ts';

/**
 * The absolute path of the file an editing call changed, read from the call's folder; none for another call or an
 * empty path.
 */
const editedPath = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;

  return pipe(
    Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse'])),
    Option.flatMap((call) => {
      return call.toolInput.filePath;
    }),
    Option.filter(String.isNonEmpty),
    Option.map((file) => {
      return path.resolve(input.cwd, file);
    }),
  );
});

/**
 * A path as the file system resolves it, every symbolic link followed; none for a path that is missing, cannot be read
 * or loops (`absentWhenUnreadable`), and a defect for any other failure.
 */
const realPath = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return absentWhenUnreadable(fileSystem.realPath(file));
  });
};

/**
 * The edited file as the Policy formats it: its path, and its path relative to the folder the Policy works in, both
 * where the file system puts them, so a link out of the folder is not followed; none for a file that is no regular file
 * or lies outside the folder.
 */
const fileInRoot = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const regular = yield* absentWhenUnreadable(fileSystem.stat(file)).pipe(
    Effect.map((info) => {
      return Option.exists(info, (found) => {
        return found.type === 'File';
      });
    }),
  );

  const realRoot = yield* realPath(root);
  const realFile = yield* realPath(file);

  if (!regular || Option.isNone(realRoot) || Option.isNone(realFile)) {
    return Option.none<string>();
  }

  return relativeWithin(path, realFile.value, realRoot.value);
});

/**
 * The first formatter that takes the file: its glob matches the file's path relative to the folder, and the folder
 * holds its `whenFile`, if it names one.
 */
const chosenFormatter = (formatters: readonly Formatter[], root: string, relative: string) => {
  const holds = rootHolds(root);

  return Effect.findFirst(formatters, (formatter) => {
    if (!matchesAnyGlob(formatter.globs)(relative)) {
      return Effect.succeed(false);
    }

    return Option.match(formatter.whenFile, {
      onNone: () => {
        return Effect.succeed(true);
      },
      onSome: holds,
    });
  });
};

/**
 * A file with the formatter that takes it.
 */
interface TakenFile {
  readonly file: string;
  readonly formatter: Formatter;
}

/**
 * The files a call changed that a formatter takes, each with the first formatter that takes it: regular files inside
 * the given folder only.
 */
const takenFiles = (formatters: readonly Formatter[], root: string) => {
  return Effect.fnUntraced(function* (files: readonly string[]) {
    const taken = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (file: string) {
        const relative = yield* fileInRoot(root, file);

        if (Option.isNone(relative)) {
          return Option.none<TakenFile>();
        }

        const formatter = yield* chosenFormatter(formatters, root, relative.value);

        return Option.map(formatter, (found) => {
          return {
            file,
            formatter: found,
          };
        });
      }),
      {
        concurrency: 'unbounded',
      },
    );

    return Array.getSomes(taken);
  });
};

/**
 * Formats the given files, each with its formatter, a few at a time.
 */
const formatAll = (taken: readonly TakenFile[], root: string, deadline: Duration.Duration) => {
  return Effect.forEach(
    taken,
    ({ file, formatter }) => {
      return formatWith(
        formatter,
        {
          file,
          root,
        },
        deadline,
      );
    },
    {
      concurrency: SHELL_WRITES_CONCURRENCY,
      discard: true,
    },
  );
};

/**
 * Formats the file an editing call changed in the folder the Policy works in for it (`folderForFile`), so a linked
 * worktree's file is formatted by the worktree's own formatter and configuration; a file no formatter takes there is
 * left alone without a word.
 */
const formatEdited = (formatters: readonly Formatter[], deadline: Duration.Duration) => {
  return Effect.fnUntraced(function* (input: HookInput) {
    const { root } = yield* PolicyRoot;
    const file = yield* editedPath(input);

    if (Option.isNone(file)) {
      return;
    }

    const folder = yield* folderForFile(root, file.value);
    const taken = yield* takenFiles(formatters, folder)([file.value]);

    yield* formatAll(taken, folder, deadline);
  });
};

/**
 * Formats the files a `Bash` call wrote (`writtenSince`) in the checkout it ran in: none past `shellWritesLimit`, where
 * a note names the count.
 */
const formatWritten = (formatters: readonly Formatter[], options: FormatOnEditOptions, entry: ConstructedEntry) => {
  const deadline = formatDeadline(options);
  const limit = shellWritesLimit(options);

  return Effect.fnUntraced(function* (input: HookInput) {
    const { root } = yield* PolicyRoot;

    const written = yield* writtenSince(input, {
      folder: root,
      policy: entry.id,
      toolUse: toolUseOf(input),
    });

    if (Option.isNone(written)) {
      return;
    }

    const { files, folder } = written.value;
    const taken = yield* takenFiles(formatters, folder)(files);

    if (taken.length > limit) {
      yield* skipNote(`the command wrote ${taken.length} files a formatter takes, more than shellWritesLimit (${limit}), so none was formatted.`);

      return;
    }

    yield* formatAll(taken, folder, deadline);
  });
};

/**
 * What {@link formatOnEditRuleWith} does after a Verdict: what a rule does after one, with the git reads it asks in its
 * context.
 */
type RuleAfterVerdictReadingGit = (input: HookInput, verdict: Verdict) => Effect.Effect<void, Error, ConstructorServices | GitReads | PolicyServices>;

/**
 * The format-on-edit Policy's work after a Verdict for the given options (`format-on-edit-constructor.ts`), leaving the
 * `GitReads` it asks which files a `Bash` call wrote to its context: it formats the edited file once the call is
 * answered, so `harness-kit explain` formats nothing. With `shellWrites` it marks the working copy before a `Bash` call
 * and formats the files the call wrote after it.
 */
export const formatOnEditRuleWith = (options: FormatOnEditOptions, entry: ConstructedEntry): RuleAfterVerdictReadingGit => {
  const formatters = Array.map(options.formatters, formatterOf);
  const format = formatEdited(formatters, formatDeadline(options));
  const mark = markWorkingCopy(entry);
  const formatShell = formatWritten(formatters, options, entry);

  return (input, verdict) => {
    if (options.shellWrites === true && HookInputSchema.isAnyOf(['PreToolUse'])(input) && input.toolName === 'Bash') {
      return mark(input, verdict);
    }

    if (options.shellWrites === true && HookInputSchema.isAnyOf(['PostToolUse'])(input) && input.toolName === 'Bash') {
      return formatShell(input);
    }

    return format(input);
  };
};

/**
 * The format-on-edit Policy's work after a Verdict ({@link formatOnEditRuleWith}), on the git reads of the process
 * spawner and file system the Policies are given.
 */
export const formatOnEditRule = (options: FormatOnEditOptions, entry: ConstructedEntry): RuleAfterVerdict => {
  const rule = formatOnEditRuleWith(options, entry);

  return (input, verdict) => {
    return rule(input, verdict).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  };
};
