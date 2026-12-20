import { gitRead } from '@microeinhundert/git';
import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';
import { CommandLine } from 'effect/process';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { directoriesOf } from '#src/features/worktree/api/checkout-heads.ts';
import { worktreeList } from '#src/features/worktree/api/worktree-list.ts';
import { type Checkouts, inMainCheckout, type MainCheckoutCommandsOptions, mainCheckoutDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandInWorktree, type FoundCommand } from '#src/features/worktree/model/main-checkout-fix.ts';
import { gitFolder, resolvedPath } from '#src/shared/model/git-commands.ts';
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
 * The folder a `cd` or `pushd` moves the shell to, against the folder it runs in: none for a bare `cd` (home), `cd -`,
 * a `popd` and any move the parser cannot follow.
 */
const movedTo = (command: ScreenedCommand) => {
  const operand = Array.findFirst(Array.drop(command.words, 1), (word) => {
    return !pipe(word, String.startsWith('-'));
  });

  const moves = Option.exists(Array.head(command.words), (program) => {
    return program === 'cd' || program === 'pushd';
  });

  if (!moves) {
    return Option.none<string>();
  }

  return Option.flatMap(operand, (target) => {
    return Option.map(command.cwd, (folder) => {
      return resolvedPath(folder, target);
    });
  });
};

/**
 * The folder the Policy judges a command by: the folder it runs in for a program, the folder it moves to for a `cd` or
 * `pushd` that ends the line (`last`), and none for a move the line goes on from.
 */
const judgedFolder = (command: ScreenedCommand, last: Option.Option<ScreenedCommand>) => {
  if (!movesFolder(command)) {
    return folderOf(command);
  }

  return Option.filter(movedTo(command), () => {
    return Option.exists(last, (final) => {
      return final === command;
    });
  });
};

/**
 * The command with its folder, resolved, where that folder ({@link judgedFolder}) lies in the main checkout's own
 * files.
 */
const foundInMainCheckout = (checkouts: Checkouts, last: Option.Option<ScreenedCommand>) => {
  return Effect.fnUntraced(function* (command: ScreenedCommand) {
    const path = yield* Path.Path;
    const leaves = movesFolder(command);
    const folder = judgedFolder(command, last);

    if (Option.isNone(folder)) {
      return Option.none<FoundCommand>();
    }

    const real = yield* realFolder(folder.value);

    if (!inMainCheckout(path, real, checkouts)) {
      return Option.none<FoundCommand>();
    }

    const found: FoundCommand = {
      command,
      folder: real,
      leaves,
    };

    return Option.some(found);
  });
};

/**
 * The first command of a line that runs in the main checkout's own files, or that ends the line there; the commands
 * after it are not looked at.
 */
const firstInMainCheckout = (commands: readonly ScreenedCommand[], checkouts: Checkouts) => {
  const found = foundInMainCheckout(checkouts, Array.last(commands));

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
          leaves: command.leaves,
          mainRoot: checkouts.value.mainRoot,
          worktree: checkouts.value.worktree,
        });
      },
    });
  });
};
