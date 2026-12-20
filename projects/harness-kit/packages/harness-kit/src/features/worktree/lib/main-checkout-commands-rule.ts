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
import { type Checkouts, inMainCheckout, type MainCheckoutCommandsOptions, mainCheckoutDecision, Reached, Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandIn, moveTo, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { gitFolder } from '#src/shared/model/git-commands.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';
import { type ScreenedCommand, type ScreenedLine, screenedLine } from '#src/shared/model/screened-commands.ts';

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
 * Whether a word holds an expansion or a substitution the shell replaces (`$X`, `$(…)`, a backtick, a leading `~`):
 * parsed words keep those as written.
 */
const expands = (word: string) => {
  if (pipe(word, String.startsWith('~'))) {
    return true;
  }

  return pipe(word, String.includes('$')) || pipe(word, String.includes('`'));
};

/**
 * The folder a command runs in, followed through the shell's `cd`, `pushd` and `popd` and, for git, through `-C`; none
 * where the parser cannot follow it, a `-C` that names its folder with an expansion included.
 */
const folderOf = (command: ScreenedCommand) => {
  const isGit = Option.exists(Array.head(command.words), (program) => {
    return programName(program) === 'git';
  });

  if (!isGit) {
    return command.cwd;
  }

  const invocation = gitInvocation(Array.drop(command.words, 1));

  const lost = Array.some(invocation.options, (option) => {
    if (option.name !== '-C') {
      return false;
    }

    return Option.exists(option.value, expands);
  });

  if (lost) {
    return Option.none<string>();
  }

  return gitFolder(command.cwd, invocation);
};

/**
 * Whether a command is judged by the folder it runs in: a local command that is not one of the
 * {@link FOLDER_BUILTINS}, whose move the line's end judges.
 */
const isJudged = (command: ScreenedCommand) => {
  return !command.remote && !movesFolder(command);
};

/**
 * A folder, resolved, where it lies in the main checkout's own files.
 */
const inMainCheckoutAt = Effect.fnUntraced(function* (checkouts: Checkouts, folder: string) {
  const path = yield* Path.Path;
  const real = yield* realFolder(folder);

  return Option.liftPredicate(real, (resolved) => {
    return inMainCheckout(path, resolved, checkouts);
  });
});

/**
 * A command that runs in the main checkout, with its folder there, resolved.
 */
interface Found {
  readonly command: ScreenedCommand;
  readonly folder: string;
}

/**
 * The first command of a line that runs in the main checkout's own files; the commands after it are not looked at.
 */
const firstInMainCheckout = (commands: readonly ScreenedCommand[], checkouts: Checkouts) => {
  return Effect.findFirstFilter(Array.filter(commands, isJudged), (command) => {
    const folder = folderOf(command);

    if (Option.isNone(folder)) {
      return Effect.succeed(Result.failVoid);
    }

    const found = Effect.map(inMainCheckoutAt(checkouts, folder.value), (real) => {
      return Option.map(real, (resolved): Found => {
        return {
          command,
          folder: resolved,
        };
      });
    });

    return Effect.map(found, Result.fromOption(Function.constVoid));
  });
};

/**
 * How a line reaches the main checkout, with the fix that aims it at the worktree.
 */
interface Reaching {
  readonly fix: string;
  readonly reached: Reached;
}

/**
 * How a line reaches the main checkout, if it does: its first command that runs there (the fix runs it in the
 * worktree's matching folder), else the line leaving the shell there, where the next call starts (the fix moves to the
 * worktree's matching folder).
 */
const reachingMainCheckout = Effect.fnUntraced(function* (line: ScreenedLine, checkouts: Checkouts) {
  const path = yield* Path.Path;
  const inside = yield* firstInMainCheckout(line.commands, checkouts);

  if (Option.isSome(inside)) {
    return Option.some<Reaching>({
      fix: commandIn(inside.value.command, worktreeFolder(path, inside.value.folder, checkouts)),
      reached: Reached.Runs({
        command: CommandLine.display(inside.value.command.words),
      }),
    });
  }

  const ending = Option.isSome(line.end) ? yield* inMainCheckoutAt(checkouts, line.end.value) : Option.none<string>();

  return Option.map(ending, (folder): Reaching => {
    return {
      fix: moveTo(worktreeFolder(path, folder, checkouts)),
      reached: Reached.Leaves({
        folder,
      }),
    };
  });
});

/**
 * What the Policy cannot judge in a line, the first such thing: a line the parser reads only in part, a command whose
 * folder it cannot follow (with the same command in the worktree's root), or a line that leaves the shell in a folder
 * it cannot follow.
 */
const unjudgedOf = (line: ScreenedLine, worktree: string): Option.Option<Unjudged> => {
  const lost = Array.findFirst(Array.filter(line.commands, isJudged), (command) => {
    return Option.isNone(folderOf(command));
  });

  if (!line.complete) {
    return Option.some(
      Unjudged.Partial({
        worktree,
      }),
    );
  }

  if (Option.isSome(lost)) {
    return Option.some(
      Unjudged.Folder({
        command: CommandLine.display(lost.value.words),
        fix: commandIn(lost.value, worktree),
        worktree,
      }),
    );
  }

  if (Option.isSome(line.end)) {
    return Option.none();
  }

  return Option.some(
    Unjudged.End({
      worktree,
    }),
  );
};

/**
 * The answer for a line that reaches the main checkout nowhere the Policy can see: with `unknown: "refuse"`, the
 * refusal of what it cannot judge in it, else an Allow.
 */
const answerUnreached = (options: MainCheckoutCommandsOptions, line: ScreenedLine, worktree: string) => {
  const unjudged = Option.filter(unjudgedOf(line, worktree), () => {
    return options.unknown === 'refuse';
  });

  return Option.match(unjudged, {
    onNone: Function.constant(DecisionSchema.cases.Allow.make({})),
    onSome: (what) => {
      return unjudgedDecision(options.decision, what);
    },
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
    const screened = screenedLine(line.value, start);
    const found = yield* reachingMainCheckout(screened, checkouts.value);

    return Option.match(found, {
      onNone: () => {
        return answerUnreached(options, screened, checkouts.value.worktree);
      },
      onSome: ({ fix, reached }) => {
        return mainCheckoutDecision(options.decision, {
          fix,
          mainRoot: checkouts.value.mainRoot,
          reached,
          worktree: checkouts.value.worktree,
        });
      },
    });
  });
};
