import { exceedsLimits, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Effect, Function, MutableHashSet, Option, Path, Result } from 'effect';
import { CommandLine } from 'effect/process';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { pathsReaching, type Reaching } from '#src/features/worktree/lib/main-checkout-paths.ts';
import { inMainCheckoutAt } from '#src/features/worktree/lib/main-checkout-places.ts';
import { type Checkouts, type MainCheckoutCommandsOptions, mainCheckoutDecision, Reached, Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { LineReadFailed } from '#src/features/worktree/model/main-checkout-failures.ts';
import { commandIn, moveTo, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { gitCommandFolder } from '#src/shared/model/git-commands.ts';
import type { LineReading, ScreenedCommand, ScreenedLine } from '#src/shared/model/screened-commands.ts';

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
 * The first of the judged commands to run in each folder the parser knows, with that folder, in the order of the line.
 */
const firstInEachFolder = (commands: readonly ScreenedCommand[]) => {
  const seen = MutableHashSet.empty<string>();

  const placed = Array.map(commands, (command) => {
    return Option.map(folderOf(command), (folder): Found => {
      return {
        command,
        folder,
      };
    });
  });

  return Array.filter(Array.getSomes(placed), ({ folder }) => {
    const first = !MutableHashSet.has(seen, folder);

    MutableHashSet.add(seen, folder);

    return first;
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
  if (!line.complete) {
    return Option.some(
      Unjudged.Partial({
        worktree,
      }),
    );
  }

  const lost = Array.findFirst(Array.filter(line.commands, isJudged), (command) => {
    return Option.isNone(folderOf(command));
  });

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
 * The line a reading gives, none where the line exceeds a limit of the walk (`exceedsLimits`): it nests too deeply for
 * the call stack, say. A reading that stops on any other error is a defect of the parser, and fails with it.
 */
const lineRead = (reading: LineReading) => {
  return Effect.try({
    catch: (thrown) => {
      return LineReadFailed.make({
        cause: thrown,
        message: `The parser stopped on ${causeProblem(thrown)}`,
      });
    },
    try: reading,
  }).pipe(
    Effect.asSome,
    Effect.catchIf(({ cause }) => {
      return exceedsLimits(cause);
    }, Function.constant(Effect.succeedNone)),
  );
};

/**
 * The refusal of a line one reading of it gives, if it does: of a line past a limit of the walk, of one that reaches
 * the main checkout, or, with `unknown: "refuse"`, of what the reading cannot judge.
 */
const refusalOf = Effect.fnUntraced(function* (reading: LineReading, checkouts: Checkouts, options: MainCheckoutCommandsOptions) {
  const { mainRoot, worktree } = checkouts;
  const line = yield* lineRead(reading);

  if (Option.isNone(line)) {
    return Option.some(
      unjudgedDecision(
        options.decision,
        Unjudged.Limit({
          worktree,
        }),
      ),
    );
  }

  const reaching = yield* reachingMainCheckout(line.value, checkouts, options);

  if (Option.isSome(reaching)) {
    return Option.some(
      mainCheckoutDecision(options.decision, {
        ...reaching.value,
        mainRoot,
        worktree,
      }),
    );
  }

  if (options.unknown !== 'refuse') {
    return Option.none();
  }

  return Option.map(unjudgedOf(line.value, worktree), (unjudged) => {
    return unjudgedDecision(options.decision, unjudged);
  });
});

/**
 * The Decision for a line: the refusal of the first of its readings that gives one, else an Allow. A reading is walked
 * only once those before it refuse nothing, so that a costly one never keeps a refusal from being answered in time.
 */
export const lineDecision = Effect.fn('lineDecision')(function* (readings: readonly LineReading[], checkouts: Checkouts, options: MainCheckoutCommandsOptions) {
  const refusal = yield* Effect.findFirstFilter(readings, (reading) => {
    return Effect.map(refusalOf(reading, checkouts, options), Result.fromOption(Function.constVoid));
  });

  return Option.getOrElse(refusal, () => {
    return DecisionSchema.cases.Allow.make({});
  });
});
