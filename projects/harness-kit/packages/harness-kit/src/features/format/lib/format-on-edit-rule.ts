import { absentWhenUnreadable, matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Clock, type Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import type { RuleAfterVerdict } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry, ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { takeMark, writtenSince } from '#src/features/format/api/shell-writes.ts';
import { formatWith, rootHolds, skipNote } from '#src/features/format/lib/formatter-run.ts';
import { formatDeadline, type FormatOnEditOptions, type Formatter, formatterOf, SHELL_WRITES_CONCURRENCY, shellWritesLimit } from '#src/features/format/model/formatter.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { rootRelative } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';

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

  return yield* rootRelative(realRoot.value, realFile.value);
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
 * Formats the file an editing call changed with the first formatter that takes it, when it is a regular file inside
 * the folder the Policy works in; anything else is left alone without a word.
 */
const formatEdited = (formatters: readonly Formatter[], deadline: Duration.Duration) => {
  return Effect.fnUntraced(function* (input: HookInput) {
    const { root } = yield* PolicyRoot;
    const file = yield* editedPath(input);

    if (Option.isNone(file)) {
      return;
    }

    const relative = yield* fileInRoot(root, file.value);

    if (Option.isNone(relative)) {
      return;
    }

    const formatter = yield* chosenFormatter(formatters, root, relative.value);

    if (Option.isSome(formatter)) {
      yield* formatWith(
        formatter.value,
        {
          file: file.value,
          root,
        },
        deadline,
      );
    }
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
 * The files of a `Bash` call's writing that a formatter takes, each with the formatter that takes it: inside the folder
 * the Policy works in, regular files only.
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
 * The id Claude Code gives a tool call, if it sends one; none for any other call.
 */
const toolUseOf = (input: HookInput) => {
  return pipe(
    Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse'])),
    Option.flatMap((call) => {
      return call.toolUseId;
    }),
  );
};

/**
 * Formats the files a `Bash` call wrote (`writtenSince`): none past `shellWritesLimit`, where a note names the count.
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

    const taken = yield* takenFiles(formatters, root)(written);

    if (taken.length > limit) {
      yield* skipNote(`the command wrote ${taken.length} files a formatter takes, more than shellWritesLimit (${limit}), so none was formatted.`);

      return;
    }

    yield* formatAll(taken, root, deadline);
  });
};

/**
 * Marks the working copy before a `Bash` call, for the files it writes to be told after it; not for a call the
 * Verdict refuses, which never runs. A call the Verdict asks the user about is marked, since it runs once they allow
 * it; the mark of one they decline is dropped by a later call (`takeMark`).
 */
const markWorkingCopy = (entry: ConstructedEntry) => {
  return Effect.fnUntraced(function* (input: HookInput, verdict: Verdict) {
    if (Option.isSome(verdict.denial)) {
      return;
    }

    const { root } = yield* PolicyRoot;
    const time = yield* Clock.currentTimeMillis;

    yield* takeMark(input, {
      folder: root,
      policy: entry.id,
      time,
      toolUse: toolUseOf(input),
    });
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
