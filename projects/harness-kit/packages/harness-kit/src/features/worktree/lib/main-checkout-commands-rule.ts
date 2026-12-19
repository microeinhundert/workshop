import { gitRead } from '@microeinhundert/git';
import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, FileSystem, Function, Option, Path, Result } from 'effect';
import { CommandLine } from 'effect/process';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { directoriesOf } from '#src/features/worktree/api/checkout-heads.ts';
import { worktreeList } from '#src/features/worktree/api/worktree-list.ts';
import { type Checkouts, inMainCheckout, type MainCheckoutCommandsOptions, mainCheckoutDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { gitFolder } from '#src/shared/model/git-commands.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The folder with its symbolic links resolved, as git names the checkouts; the folder itself where it does not exist.
 */
const realFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.realPath(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(folder);
    }),
  );
});

/**
 * The checkouts of the repository the linked worktree at `cwd` belongs to, each folder resolved: none for a folder in
 * a main checkout or outside a repository, for a worktree of a bare repository, which has no main checkout, and where
 * git cannot list the worktrees or name the calling one, so that the Policy allows rather than refuses what it cannot
 * judge.
 */
const checkoutsOf = Effect.fnUntraced(function* (cwd: string) {
  const directories = yield* directoriesOf(cwd);
  const listed = yield* worktreeList(cwd);
  const top = yield* gitRead(cwd, ['rev-parse', '--show-toplevel'], GIT_READ_DEADLINE).pipe(Effect.orElseSucceed(Option.none<string>));

  const linked = Option.exists(directories, ({ commonDirectory, gitDirectory }) => {
    return gitDirectory !== commonDirectory;
  });

  const main = Option.filter(Option.flatMap(listed, Array.head), (entry) => {
    return !entry.bare;
  });

  if (!linked || Option.isNone(main) || Option.isNone(top) || Option.isNone(listed)) {
    return Option.none<Checkouts>();
  }

  const checkouts: Checkouts = {
    mainRoot: yield* realFolder(main.value.folder),
    worktree: yield* realFolder(top.value),
    worktrees: yield* Effect.forEach(
      Array.drop(listed.value, 1),
      ({ folder }) => {
        return realFolder(folder);
      },
      {
        concurrency: 1,
      },
    ),
  };

  return Option.some(checkouts);
});

/**
 * The shell builtins that only move the shell's folder, which the parser follows: they run nothing in it.
 */
const FOLDER_BUILTINS = ['cd', 'popd', 'pushd'];

/**
 * Whether a command is one of the {@link FOLDER_BUILTINS}.
 */
const movesFolder = (command: ScreenedCommand) => {
  return Option.exists(Array.head(command.words), (program) => {
    return Array.contains(FOLDER_BUILTINS, program);
  });
};

/**
 * The folder a command runs in, followed through the shell's `cd`, `pushd` and `popd` and, for git, through `-C`; none
 * where the parser cannot follow it.
 */
const folderOf = (command: ScreenedCommand) => {
  const isGit = Option.exists(Array.head(command.words), (program) => {
    return programName(program) === 'git';
  });

  if (!isGit) {
    return command.cwd;
  }

  return gitFolder(command.cwd, gitInvocation(Array.drop(command.words, 1)));
};

/**
 * A command that runs in the main checkout's own files, with its folder there, resolved.
 */
interface FoundCommand {
  readonly command: ScreenedCommand;
  readonly folder: string;
}

/**
 * Words as a command line a shell runs (`CommandLine.join`); as text to read (`CommandLine.display`) for the words
 * `join` cannot write, which only a NUL character makes and parsed shell words never hold.
 */
const runnable = (words: readonly string[]) => {
  return Result.getOrElse(CommandLine.join(words), () => {
    return CommandLine.display(words);
  });
};

/**
 * The command aimed at the worktree's folder that stands where its folder stands in the main checkout, its words
 * quoted so that a shell runs them as they were: `git -C <folder> …` for a git command that names a folder with `-C`,
 * else `cd <folder> && …`.
 */
const commandInWorktree = (path: Path.Path, { command, folder }: FoundCommand, checkouts: Checkouts) => {
  const target = path.join(checkouts.worktree, path.relative(checkouts.mainRoot, folder));
  const invocation = gitInvocation(Array.drop(command.words, 1));

  const named = Array.some(invocation.options, (option) => {
    return option.name === '-C';
  });

  if (named && Option.isSome(invocation.subcommand)) {
    return runnable([...Array.take(command.words, 1), '-C', target, invocation.subcommand.value, ...invocation.args]);
  }

  return `cd ${runnable([target])} && ${runnable(command.words)}`;
};

/**
 * The command with its folder, resolved, where the command runs in the main checkout's own files: it runs a program
 * (not a `cd`) in a folder the parser follows.
 */
const foundInMainCheckout = (checkouts: Checkouts) => {
  return Effect.fnUntraced(function* (command: ScreenedCommand) {
    const path = yield* Path.Path;
    const folder = folderOf(command);

    if (movesFolder(command) || Option.isNone(folder)) {
      return Option.none<FoundCommand>();
    }

    const real = yield* realFolder(folder.value);

    if (!inMainCheckout(path, real, checkouts)) {
      return Option.none<FoundCommand>();
    }

    const found: FoundCommand = {
      command,
      folder: real,
    };

    return Option.some(found);
  });
};

/**
 * The first command of a line that runs in the main checkout's own files; the commands after it are not looked at.
 */
const firstInMainCheckout = (commands: readonly ScreenedCommand[], checkouts: Checkouts) => {
  const found = foundInMainCheckout(checkouts);

  return Effect.findFirstFilter(commands, (command) => {
    return Effect.map(found(command), Result.fromOption(Function.constVoid));
  });
};

/**
 * The Bash command line of a `PreToolUse` call; none for any other call.
 */
const commandLineOf = (input: HookInput) => {
  return Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), (call) => {
    return call.toolInput.command;
  });
};

/**
 * The rule of `main-checkout-commands` (`main-checkout-commands-constructor.ts`): decides a Bash call from a linked
 * worktree by the folders its commands run in.
 */
export const mainCheckoutCommandsRule = (options: MainCheckoutCommandsOptions): RuleRun => {
  return Effect.fn('mainCheckoutCommandsRule')(function* (input) {
    const line = commandLineOf(input);
    const checkouts = yield* checkoutsOf(input.cwd);

    if (Option.isNone(line) || Option.isNone(checkouts)) {
      return DecisionSchema.cases.Allow.make({});
    }

    const path = yield* Path.Path;
    const start = yield* commandStart(input.cwd);
    const found = yield* firstInMainCheckout(screenedCommands(line.value, start), checkouts.value);

    return Option.match(found, {
      onNone: Function.constant(DecisionSchema.cases.Allow.make({})),
      onSome: (command) => {
        return mainCheckoutDecision(options.decision, {
          command: CommandLine.display(command.command.words),
          fix: commandInWorktree(path, command, checkouts.value),
          mainRoot: checkouts.value.mainRoot,
          worktree: checkouts.value.worktree,
        });
      },
    });
  });
};
