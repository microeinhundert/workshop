import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Option, Path, pipe, Ref, String } from 'effect';

import type { RuleAfterVerdict } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry, ConstructorServices } from '#src/features/config/model/policy-constructor.ts';
import { writtenSince } from '#src/features/format/api/shell-mark-store.ts';
import { skipNote } from '#src/features/format/lib/format-notes.ts';
import { type FormatRun, formatWith, type TakenFile } from '#src/features/format/lib/formatter-run.ts';
import { markWorkingCopy, toolUseOf } from '#src/features/format/lib/shell-marks.ts';
import { formatterOf } from '#src/features/format/model/configured-formatter.ts';
import { type FormatOnEditOptions, SHELL_WRITES_CONCURRENCY } from '#src/features/format/model/format-on-edit-options.ts';
import { type FormatRefusal, refusalNotes } from '#src/features/format/model/format-refusal.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { tellAgent } from '#src/features/hook/lib/agent-notes.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { runsIn } from '#src/features/project-tool/lib/tool-command.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { folderForFile } from '#src/features/project/lib/call-checkout.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { regularFileWithin } from '#src/shared/api/folder-files.ts';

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
 * The first formatter that takes the file: its glob matches the file's path relative to the folder, and the folder
 * holds its `whenFile`, if it names one.
 */
const chosenFormatter = (formatters: readonly ProjectTool[], root: string, relative: string) => {
  return Effect.findFirst(formatters, (formatter) => {
    if (!matchesAnyGlob(formatter.globs)(relative)) {
      return Effect.succeed(false);
    }

    return runsIn(root, formatter);
  });
};

/**
 * The files a call changed that a formatter takes, each with the first formatter that takes it: regular files inside
 * the given folder only.
 */
const takenFiles = (formatters: readonly ProjectTool[], root: string) => {
  return Effect.fnUntraced(function* (files: readonly string[]) {
    const taken = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (file: string) {
        const relative = yield* regularFileWithin(root, file);

        if (Option.isNone(relative)) {
          return Option.none<TakenFile>();
        }

        const formatter = yield* chosenFormatter(formatters, root, relative.value);

        return Option.map(formatter, (found) => {
          return {
            file,
            formatter: found,
            relative: relative.value,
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
 * Tells the agent of the given refusals, in the order of the given files, whichever formatter ended first.
 */
const tellRefusals = Effect.fnUntraced(function* (taken: readonly TakenFile[], refused: Ref.Ref<readonly FormatRefusal[]>) {
  const refusals = yield* Ref.get(refused);

  const ordered = Array.map(taken, ({ relative }) => {
    return Array.findFirst(refusals, ({ file }) => {
      return file === relative;
    });
  });

  yield* Effect.forEach(refusalNotes(Array.getSomes(ordered)), tellAgent, {
    concurrency: 1,
    discard: true,
  });
});

/**
 * Formats the given files, each with its formatter, a few at a time, and tells the agent which of them a formatter
 * refused: those known by then where the Policy's timeout ends the formatting.
 */
const formatAll = Effect.fnUntraced(function* (taken: readonly TakenFile[], run: FormatRun) {
  const refused = yield* Ref.make<readonly FormatRefusal[]>([]);

  /**
   * Keeps the refusal of a file, if it has one.
   */
  const keep = (refusal: Option.Option<FormatRefusal>) => {
    return Ref.update(refused, Array.appendAll(Option.toArray(refusal)));
  };

  yield* Effect.forEach(
    taken,
    (file) => {
      return Effect.flatMap(formatWith(file, run), keep);
    },
    {
      concurrency: SHELL_WRITES_CONCURRENCY,
      discard: true,
    },
  ).pipe(Effect.ensuring(tellRefusals(taken, refused)));
});

/**
 * Formats the file an editing call changed in the folder the Policy works in for it (`folderForFile`), so a linked
 * worktree's file is formatted by the worktree's own formatter and configuration; a file no formatter takes there is
 * left alone without a word.
 */
const formatEdited = (formatters: readonly ProjectTool[], deadline: Duration.Duration) => {
  return Effect.fnUntraced(function* (input: HookInput) {
    const { root } = yield* PolicyRoot;
    const file = yield* editedPath(input);

    if (Option.isNone(file)) {
      return;
    }

    const folder = yield* folderForFile(root, file.value);
    const taken = yield* takenFiles(formatters, folder)([file.value]);

    yield* formatAll(taken, {
      call: input,
      deadline,
      root: folder,
    });
  });
};

/**
 * Formats the files a `Bash` call wrote (`writtenSince`) in the checkout it ran in: none past `shellWritesLimit`, where
 * a skip note names the count (`skipNote`).
 */
const formatWritten = (formatters: readonly ProjectTool[], options: FormatOnEditOptions, entry: ConstructedEntry) => {
  const deadline = Duration.millis(options.deadlineMillis);
  const limit = options.shellWritesLimit;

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

    yield* formatAll(taken, {
      call: input,
      deadline,
      root: folder,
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
  const format = formatEdited(formatters, Duration.millis(options.deadlineMillis));
  const mark = markWorkingCopy(entry);
  const formatShell = formatWritten(formatters, options, entry);

  return (input, verdict) => {
    if (options.shellWrites && HookInputSchema.isAnyOf(['PreToolUse'])(input) && input.toolName === 'Bash') {
      return mark(input, verdict);
    }

    if (options.shellWrites && HookInputSchema.isAnyOf(['PostToolUse'])(input) && input.toolName === 'Bash') {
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
