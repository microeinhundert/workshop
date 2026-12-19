import { gitRead } from '@microeinhundert/git';
import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, FileSystem, Function, Option, Path } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { directoriesOf } from '#src/features/worktree/api/checkout-heads.ts';
import { registeredWorktrees } from '#src/features/worktree/api/worktree-disk.ts';
import { type Checkouts, inMainCheckout, type MainCheckoutCommandsOptions, mainCheckoutDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { gitFolder } from '#src/shared/model/git-commands.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The checkouts of the repository the linked worktree at `cwd` belongs to, with the worktree's own root: none for a
 * folder in a main checkout or outside a repository, and where git cannot tell.
 */
const checkoutsOf = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;
  const directories = yield* directoriesOf(cwd);

  if (Option.isNone(directories) || directories.value.gitDirectory === directories.value.commonDirectory) {
    return Option.none<
      Checkouts & {
        readonly worktree: string;
      }
    >();
  }

  const mainRoot = path.dirname(directories.value.commonDirectory);
  const top = yield* gitRead(cwd, ['rev-parse', '--show-toplevel'], GIT_READ_DEADLINE).pipe(Effect.orElseSucceed(Option.none<string>));
  const worktrees = yield* registeredWorktrees(mainRoot).pipe(Effect.orElseSucceed(Array.empty<string>));

  return Option.map(top, (worktree) => {
    return {
      mainRoot,
      worktree,
      worktrees,
    };
  });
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
 * The command aimed at the worktree: `git -C <worktree> …` for a git command that names a folder with `-C`, else
 * `cd <worktree> && …`.
 */
const commandInWorktree = (command: ScreenedCommand, worktree: string) => {
  const invocation = gitInvocation(Array.drop(command.words, 1));

  const named = Array.some(invocation.options, (option) => {
    return option.name === '-C';
  });

  if (named && Option.isSome(invocation.subcommand)) {
    return `git -C ${worktree} ${Array.join([invocation.subcommand.value, ...invocation.args], ' ')}`;
  }

  return `cd ${worktree} && ${Array.join(command.words, ' ')}`;
};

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
 * Whether the command runs in the main checkout's own files: it runs a program (not a `cd`) in a folder the parser
 * follows.
 */
const runsInMainCheckout = (checkouts: Checkouts) => {
  return Effect.fnUntraced(function* (command: ScreenedCommand) {
    const path = yield* Path.Path;
    const folder = folderOf(command);

    if (movesFolder(command) || Option.isNone(folder)) {
      return false;
    }

    const real = yield* realFolder(folder.value);

    return inMainCheckout(path, real, checkouts);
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

    const start = yield* commandStart(input.cwd);
    const found = yield* Effect.findFirst(screenedCommands(line.value, start), runsInMainCheckout(checkouts.value));

    return Option.match(found, {
      onNone: Function.constant(DecisionSchema.cases.Allow.make({})),
      onSome: (command) => {
        return mainCheckoutDecision(options.decision, {
          command: Array.join(command.words, ' '),
          fix: commandInWorktree(command, checkouts.value.worktree),
          mainRoot: checkouts.value.mainRoot,
          worktree: checkouts.value.worktree,
        });
      },
    });
  });
};
