import { gitRead } from '@microeinhundert/git';
import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, Option, Path, pipe, Result } from 'effect';
import { CommandLine } from 'effect/process';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { directoriesOf } from '#src/features/worktree/api/checkout-heads.ts';
import { worktreeList } from '#src/features/worktree/api/worktree-list.ts';
import { pathsReaching, type Reaching } from '#src/features/worktree/lib/main-checkout-paths.ts';
import { inMainCheckoutAt, realFolder } from '#src/features/worktree/lib/main-checkout-places.ts';
import { type Checkouts, type MainCheckoutCommandsOptions, mainCheckoutDecision, Reached, Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandIn, moveTo, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { gitCommandFolder } from '#src/shared/model/git-commands.ts';
import { GIT_READ_DEADLINE } from '#src/shared/model/git-deadlines.ts';
import { possiblyScreenedLine, type ScreenedCommand, type ScreenedLine, screenedLine } from '#src/shared/model/screened-commands.ts';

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
 * The folder a command runs in, followed through the shell's `cd`, `pushd` and `popd` and, for git, through `-C` read
 * with the values the parser knows; none where the parser cannot follow it, a `-C` whose value it cannot know included.
 */
const folderOf = (command: ScreenedCommand) => {
  const isGit = Option.exists(Array.head(command.words), (program) => {
    return programName(program) === 'git';
  });

  if (!isGit) {
    return command.cwd;
  }

  return gitCommandFolder(command);
};

/**
 * Whether a command is judged by the folder it runs in: a local command that is not one of the
 * {@link FOLDER_BUILTINS}, whose move the line's end judges.
 */
const isJudged = (command: ScreenedCommand) => {
  return !command.remote && !movesFolder(command);
};

/**
 * A command with the folder it runs in: as the parser gives it, or resolved once it is known to lie in the main
 * checkout.
 */
interface Found {
  readonly command: ScreenedCommand;
  readonly folder: string;
}

/**
 * The first of the judged commands to run in each folder the parser knows, with that folder.
 */
const firstInEachFolder = (commands: readonly ScreenedCommand[]) => {
  const placed = Array.map(commands, (command) => {
    return Option.map(folderOf(command), (folder): Found => {
      return {
        command,
        folder,
      };
    });
  });

  return Array.dedupeWith(Array.getSomes(placed), (left, right) => {
    return left.folder === right.folder;
  });
};

/**
 * The first of the judged commands of a line that runs in the main checkout's own files; the commands after it are not
 * looked at.
 */
const firstInMainCheckout = (commands: readonly ScreenedCommand[], checkouts: Checkouts) => {
  return Effect.findFirstFilter(firstInEachFolder(commands), ({ command, folder }) => {
    const found = Effect.map(inMainCheckoutAt(checkouts, folder), (real) => {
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
 * The first of the folders a line may leave the shell in that lies in the main checkout, resolved.
 */
const firstEndInside = (line: ScreenedLine, checkouts: Checkouts) => {
  return Effect.findFirstFilter(Array.getSomes(line.ends), (folder) => {
    return Effect.map(inMainCheckoutAt(checkouts, folder), Result.fromOption(Function.constVoid));
  });
};

/**
 * How a line reaches the main checkout, if it does: its first command that runs there (the fix runs it in the
 * worktree's matching folder), else, with `paths: "refuse"`, a path there it names or opens (the fix names the
 * worktree's), else the line leaving the shell there, where the next call starts (the fix moves to the worktree's
 * matching folder).
 */
const reachingMainCheckout = Effect.fnUntraced(function* (line: ScreenedLine, checkouts: Checkouts, options: MainCheckoutCommandsOptions) {
  const path = yield* Path.Path;
  const judged = Array.filter(line.commands, isJudged);
  const inside = yield* firstInMainCheckout(judged, checkouts);

  if (Option.isSome(inside)) {
    return Option.some<Reaching>({
      fix: commandIn(inside.value.command, worktreeFolder(path, inside.value.folder, checkouts)),
      reached: Reached.Runs({
        command: CommandLine.display(inside.value.command.words),
      }),
    });
  }

  const named = yield* pathsReaching(line, judged, {
    checkouts,
    paths: options.paths,
  });

  if (Option.isSome(named)) {
    return named;
  }

  const ending = yield* firstEndInside(line, checkouts);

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

  return Option.liftPredicate(
    Unjudged.End({
      worktree,
    }),
    () => {
      return Array.some(line.ends, Option.isNone);
    },
  );
};

/**
 * The answer for a line whose readings reach the main checkout nowhere the Policy can see: with `unknown: "refuse"`,
 * the refusal of the first thing it cannot judge in them, else an Allow.
 */
const answerUnreached = (options: MainCheckoutCommandsOptions, readings: readonly ScreenedLine[], worktree: string) => {
  const unjudged = pipe(
    Option.liftPredicate(readings, () => {
      return options.unknown === 'refuse';
    }),
    Option.flatMap((lines) => {
      return Option.firstSomeOf(
        Array.map(lines, (line) => {
          return unjudgedOf(line, worktree);
        }),
      );
    }),
  );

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
 * worktree by the folders its commands run in. It judges the line as it is written and through every shell it may
 * leave, and refuses what either reading finds, so that following more of the shell never lets a refused line pass.
 */
export const mainCheckoutCommandsRule = (options: MainCheckoutCommandsOptions): RuleRun => {
  return Effect.fn('mainCheckoutCommandsRule')(function* (input) {
    const line = commandLineOf(input);
    const checkouts = yield* checkoutsOf(input.cwd);

    if (Option.isNone(line) || Option.isNone(checkouts)) {
      return DecisionSchema.cases.Allow.make({});
    }

    const start = yield* commandStart(input.cwd);
    const readings = [screenedLine(line.value, start), possiblyScreenedLine(line.value, start)];

    const found = yield* Effect.findFirstFilter(readings, (reading) => {
      return Effect.map(reachingMainCheckout(reading, checkouts.value, options), Result.fromOption(Function.constVoid));
    });

    return Option.match(found, {
      onNone: () => {
        return answerUnreached(options, readings, checkouts.value.worktree);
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
