import { Array, Console, Duration, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { findProgram, runFormatter } from '#src/features/format/api/formatter-program.ts';
import { FORMAT_TIMEOUT, formatCommand, formatDeadline, type FormatOnEditOptions, FormatOnEditOptionsSchema, type Formatter, formatterOf, formatTimeout, INSTALL_PLACEHOLDER, isProgramPath } from '#src/features/format/model/formatter.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { rootRelative } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

/**
 * The editing tools whose file the Policy formats.
 */
const EDIT_TOOLS = ['Edit', 'MultiEdit', 'Write'];

/**
 * Writes a skip note on standard error, where Claude Code shows it to the user and never to the agent as a refusal.
 */
const skipNote = (note: string) => {
  return Console.error(`format-on-edit: ${note}`);
};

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
 * A path as the file system resolves it, every symbolic link followed; none for a path that cannot be resolved.
 */
const realPath = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.realPath(file);
  }).pipe(Effect.option);
};

/**
 * The edited file as the Policy formats it: its path, and its path relative to the folder the Policy works in, both
 * where the file system puts them, so a link out of the folder is not followed; none for a file that is no regular file
 * or lies outside the folder.
 */
const fileInRoot = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const regular = yield* fileSystem.stat(file).pipe(
    Effect.map((info) => {
      return info.type === 'File';
    }),
    Effect.orElseSucceed(Function.constFalse),
  );

  const realRoot = yield* realPath(root);
  const realFile = yield* realPath(file);

  if (!regular || Option.isNone(realRoot) || Option.isNone(realFile)) {
    return Option.none<string>();
  }

  return yield* rootRelative(realRoot.value, realFile.value);
});

/**
 * Whether the folder holds the given file.
 */
const rootHolds = (root: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    return yield* fileSystem.exists(path.join(root, file)).pipe(Effect.orElseSucceed(Function.constFalse));
  });
};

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
const formatWith = Effect.fnUntraced(function* (formatter: Formatter, place: { readonly file: string; readonly root: string }, deadline: Duration.Duration) {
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
      PlatformError: (error) => {
        return Effect.as(skipNote(`${program} could not be started, so the edited file was not formatted: ${error.message}`), true);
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
 * The format-on-edit Policy's rule for the given options: it allows every call and formats the edited file once the
 * call is answered, so `harness-kit explain` formats nothing.
 */
const formatOnEditRule = (options: FormatOnEditOptions): PolicyRule => {
  const format = formatEdited(Array.map(options.formatters, formatterOf), formatDeadline(options));

  return {
    afterVerdict: (input) => {
      return format(input);
    },
    events: ['PostToolUse'],
    run: Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({}))),
    tools: EDIT_TOOLS,
  };
};

/**
 * The constructor `format-on-edit` (P10): `{ "use": "format-on-edit", "id": "format", "options": { "formatters": [{
 * "preset": "standardrb" }, { "preset": "rubocop" }, { "glob": "**\/*.ts", "run": ["node_modules/.bin/prettier",
 * "--write", "{file}"] }] } }` runs, after an `Edit`, `MultiEdit` or `Write`, the first formatter that takes the edited
 * file, on that one file and only inside the folder the Policy works in. It never blocks: it allows every call, and a
 * formatter that is missing, fails to start or outlasts its deadline leaves a note on standard error. Its timeout
 * covers the deadline its options give. It fails open, and no change of its options loosens a guardrail, since it
 * guards nothing.
 */
export const FORMAT_ON_EDIT = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: formatOnEditRule,
  name: PolicyConstructorNameSchema.make('format-on-edit'),
  options: FormatOnEditOptionsSchema,
  timeout: FORMAT_TIMEOUT,
  timeoutOf: formatTimeout,
});
