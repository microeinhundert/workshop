import { Console, Duration, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';

import { findProgram, runFormatter } from '#src/features/format/api/formatter-program.ts';
import { formatCommand, type Formatter, INSTALL_PLACEHOLDER, isProgramPath } from '#src/features/format/model/formatter.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Writes a skip note on standard error, where Claude Code shows it to the user and never to the agent as a refusal.
 */
export const skipNote = (note: string) => {
  return Console.error(`format-on-edit: ${note}`);
};

/**
 * Whether the folder holds the given file.
 */
export const rootHolds = (root: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    return yield* existsWhenReadable(fileSystem.exists(path.join(root, file)));
  });
};

/**
 * The project's package manager, or why the kit could not name it.
 */
type DetectedManager = Result.Result<ProjectPackageManager, PackageManagerFailure>;

/**
 * The install command a hint names: the project's package manager's, or, where the kit could not name the manager,
 * the project's own with the reason.
 */
const installCommand = (manager: DetectedManager) => {
  return Result.match(manager, {
    onFailure: (failure) => {
      return `the project's install command (${failure.message})`;
    },
    onSuccess: ({ install }) => {
      return `\`${install}\``;
    },
  });
};

/**
 * The note for a formatter whose program is not installed: where it was looked for, and its hint, with `{install}`
 * replaced by the project's install command.
 */
const missingNote = (program: string, formatter: Formatter, context: { readonly manager: DetectedManager; readonly prefixed: boolean }) => {
  const { manager, prefixed } = context;
  const where = isProgramPath(program) ? `${program} is missing` : `${program} is not on PATH`;

  const lockfile = Option.match(Option.filter(formatter.wrapIf, Function.constant(!prefixed)), {
    onNone: Function.constant(''),
    onSome: ({ file }) => {
      return ` and the folder has no ${file}`;
    },
  });

  const hint = Option.match(formatter.missingHint, {
    onNone: Function.constant(''),
    onSome: (text) => {
      return `; ${pipe(text, String.replaceAll(INSTALL_PLACEHOLDER, installCommand(manager)))}`;
    },
  });

  return `${where}${lockfile}, so the edited file was not formatted${hint}.`;
};

/**
 * The program a formatter's command runs, with the formatter and whether its command runs behind its prefix.
 */
interface FormatterProgram {
  readonly formatter: Formatter;
  readonly prefixed: boolean;
  readonly program: string;
}

/**
 * Where the formatter's program is installed, looked up under the project's package manager where it can be named;
 * none, after a skip note naming the project's install command, when it is missing.
 */
const installedProgram = Effect.fnUntraced(function* (root: string, { formatter, prefixed, program }: FormatterProgram) {
  const manager = yield* Effect.result(projectPackageManager(root));
  const found = yield* findProgram(root, program, Result.getSuccess(manager));

  if (Option.isNone(found)) {
    yield* skipNote(
      missingNote(program, formatter, {
        manager,
        prefixed,
      }),
    );
  }

  return found;
});

/**
 * Whether the formatter's command runs behind its prefix: the folder holds the prefix's file.
 */
const isPrefixed = (formatter: Formatter, root: string) => {
  return Option.match(formatter.wrapIf, {
    onNone: () => {
      return Effect.succeed(false);
    },
    onSome: ({ file }) => {
      return rootHolds(root)(file);
    },
  });
};

/**
 * Formats the given file with the chosen formatter, in the folder: its command behind its prefix where the folder holds
 * the prefix's file. A program that is not installed, a formatter that cannot be started, that a signal ends or that
 * outlasts its deadline writes a skip note, each its own.
 */
export const formatWith = Effect.fnUntraced(function* (formatter: Formatter, place: { readonly file: string; readonly root: string }, deadline: Duration.Duration) {
  const prefixed = yield* isPrefixed(formatter, place.root);

  const [program, ...args] = formatCommand(formatter, place.file, prefixed);

  const found = yield* installedProgram(place.root, {
    formatter,
    prefixed,
    program,
  });

  if (Option.isNone(found)) {
    return;
  }

  const ended = yield* runFormatter(place.root, [found.value, ...args], deadline).pipe(
    Effect.catchTags({
      ProcessLost: (lost) => {
        return Effect.as(skipNote(`${program} was lost after it started, so the edited file may be formatted in part: ${lost.message}`), true);
      },
      ProcessNotStarted: (notStarted) => {
        return Effect.as(skipNote(`${program} could not be started, so the edited file was not formatted: ${notStarted.message}`), true);
      },
      ProcessSignalled: (signalled) => {
        return Effect.as(skipNote(`${program} was ended by ${signalled.signal}; the edited file may be formatted in part.`), true);
      },
    }),
  );

  if (!ended) {
    yield* skipNote(`${program} did not finish within ${Duration.format(deadline)} and was stopped; the edited file may be formatted in part.`);
  }
});
