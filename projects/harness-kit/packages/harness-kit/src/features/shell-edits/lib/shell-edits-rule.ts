import { Array, Effect, Option, Path } from 'effect';

import type { RuleAfterVerdict, RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { hasWrittenFiles, type ShellWritten, writtenSince } from '#src/features/format/api/shell-mark-store.ts';
import { markWorkingCopy, toolUseOf } from '#src/features/format/lib/shell-marks.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { trackedFiles } from '#src/features/shell-edits/api/tracked-files.ts';
import { type EditedFiles, editedFiles } from '#src/features/shell-edits/model/edited-files.ts';
import { editedNote } from '#src/features/shell-edits/model/edited-note.ts';
import type { ShellEditsOptions } from '#src/features/shell-edits/model/shell-edits-options.ts';
import { screenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * Whether a call is a `Bash` call before it runs.
 */
const isBashBeforeRun = (input: HookInput): input is typeof HookInputSchema.cases.PreToolUse.Type => {
  return HookInputSchema.isAnyOf(['PreToolUse'])(input) && input.toolName === 'Bash';
};

/**
 * The command line of a `Bash` call once it ran; none for any other call.
 */
const ranLine = (input: HookInput) => {
  return Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse'])), (call) => {
    return Option.filter(call.toolInput.command, () => {
      return call.toolName === 'Bash';
    });
  });
};

/**
 * What a `Bash` call wrote (`writtenSince`) with only the files git tracks
 * in the folder the Policy works in for it; none where it changed none.
 */
const changedTracked = Effect.fnUntraced(function* (input: HookInput, entry: ConstructedEntry) {
  const { root } = yield* PolicyRoot;

  const written = yield* writtenSince(input, {
    folder: root,
    policy: entry.id,
    toolUse: toolUseOf(input),
  });

  if (Option.isNone(written)) {
    return Option.none<ShellWritten>();
  }

  const { cwd, files, folder } = written.value;
  const tracked = yield* trackedFiles(folder);

  return Option.liftPredicate<ShellWritten>(
    {
      cwd,
      files: Array.intersection(files, tracked),
      folder,
    },
    hasWrittenFiles,
  );
});

/**
 * An entry of `shell-edits`: its decoded options and the entry itself.
 */
interface ShellEditsEntry {
  readonly entry: ConstructedEntry;
  readonly options: ShellEditsOptions;
}

/**
 * An edit as a note shows it, its files by their paths relative to the given folder.
 */
const shownFrom = (folder: string, path: Path.Path) => {
  return ({ files, through }: EditedFiles): EditedFiles => {
    return {
      files: Array.map(files, (file) => {
        return path.relative(folder, file);
      }),
      through,
    };
  };
};

/**
 * The note on the tracked files a `Bash` call edited through code, by their paths
 * relative to the folder the Policy works in for the call; none where it edited none.
 */
const noteOf = Effect.fnUntraced(function* (input: HookInput, line: string, { entry, options }: ShellEditsEntry) {
  const path = yield* Path.Path;
  const changed = yield* changedTracked(input, entry);

  if (Option.isNone(changed)) {
    return Option.none<string>();
  }

  const start = yield* commandStart(changed.value.cwd);

  const { guessed, told } = editedFiles(screenedLine(line, start), {
    changed: changed.value.files,
    editors: options.editors,
    path,
  });

  const shown = shownFrom(changed.value.folder, path);

  return editedNote(
    {
      guessed: Option.map(guessed, shown),
      told: Option.map(told, shown),
    },
    Option.fromUndefinedOr(options.hint),
  );
});

/**
 * The rule of `shell-edits` (`shell-edits-constructor.ts`): after a `Bash` call, a note for the
 * agent naming the tracked files the call changed through code (an editor it ran, a redirection),
 * with the step that edits them with the Edit and Write tools; every call is allowed.
 */
export const shellEditsRule = (options: ShellEditsOptions, entry: ConstructedEntry): RuleRun => {
  return Effect.fnUntraced(
    function* (input) {
      const line = ranLine(input);

      if (Option.isNone(line)) {
        return DecisionSchema.cases.Allow.make({});
      }

      const note = yield* noteOf(input, line.value, {
        entry,
        options,
      });

      return Option.match(note, {
        onNone: () => {
          return DecisionSchema.cases.Allow.make({});
        },
        onSome: (text) => {
          return DecisionSchema.cases.Context.make({
            text,
          });
        },
      });
    },
    Effect.provideServiceEffect(GitReads, GitReads.make),
  );
};

/**
 * What `shell-edits` does once a call's Verdict is known: marks the working copy before a `Bash` call that runs
 * (`markWorkingCopy`), for the files it changes to be told after it.
 */
export const shellEditsMark = (entry: ConstructedEntry): RuleAfterVerdict => {
  const mark = markWorkingCopy(entry);

  return (input, verdict) => {
    if (!isBashBeforeRun(input)) {
      return Effect.void;
    }

    return mark(input, verdict).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  };
};
