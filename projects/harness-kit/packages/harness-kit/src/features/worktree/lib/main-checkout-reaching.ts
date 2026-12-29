import { type Meter, programName, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, MutableHashSet, Option, Path, Result, String, Struct } from 'effect';

import { pathsReaching, type Reaching } from '#src/features/worktree/lib/main-checkout-paths.ts';
import { inMainCheckoutAt, type Placing } from '#src/features/worktree/lib/main-checkout-places.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import { Reached } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandIn, moveTo, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { gitCommandFolder } from '#src/shared/model/git-commands.ts';
import { shownWords } from '#src/shared/model/printed-text.ts';
import type { ScreenedCommand, ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * What judging a line reads: the checkouts, the meter its readings take
 * from, the failure to resolve a path of it, and the Policy's options.
 */
export interface Judging extends Placing {
  readonly options: MainCheckoutCommandsOptions;
}

/**
 * What a line is judged by: the checkouts, the meter its readings take from, and the Policy's options.
 */
export type LineScope = Omit<Judging, 'unanswered'>;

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
 * A judged command with the folder it runs in, none where the parser cannot follow it.
 */
export interface Placed {
  readonly command: ScreenedCommand;
  readonly folder: Option.Option<string>;
}

/**
 * What placing a command costs beside its words, in the units of a line's meter.
 */
const PLACING_COST = 100;

/**
 * What placing a command costs: git's options are read one by one, each time with
 * a copy of the words after it, and its `-C` is resolved from the shell's folder.
 */
const placingCost = ({ cwd, words }: ScreenedCommand) => {
  const folder = Option.getOrElse(cwd, Function.constant(''));

  return PLACING_COST + folder.length + words.length * (1 + Array.countBy(words, String.startsWith('-')));
};

/**
 * The judged commands of a line, each placed; those past what judging the line may still cost are left out.
 */
export const placedCommands = (line: ScreenedLine, meter: Meter) => {
  return Array.filterMap(Array.filter(line.commands, isJudged), (command) => {
    if (!spend(meter, placingCost(command), 'judging')) {
      return Result.failVoid;
    }

    return Result.succeed<Placed>({
      command,
      folder: folderOf(command),
    });
  });
};

/**
 * A command with the folder it runs in: as the parser gives it,
 * or resolved once it is known to lie in the main checkout.
 */
interface Found {
  readonly command: ScreenedCommand;
  readonly folder: string;
}

/**
 * The first of the judged commands to run in each folder the parser knows, with that folder, in the order of the line.
 */
const firstInEachFolder = (commands: readonly Placed[]) => {
  const seen = MutableHashSet.empty<string>();

  const known = Array.map(commands, ({ command, folder }) => {
    return Option.map(folder, (path): Found => {
      return {
        command,
        folder: path,
      };
    });
  });

  return Array.filter(Array.getSomes(known), ({ folder }) => {
    const first = !MutableHashSet.has(seen, folder);

    MutableHashSet.add(seen, folder);

    return first;
  });
};

/**
 * The first of the judged commands of a line that runs in the main
 * checkout's own files; the commands after it are not looked at.
 */
const firstInMainCheckout = (commands: readonly Placed[], judging: Judging) => {
  return Effect.findFirstFilter(firstInEachFolder(commands), ({ command, folder }) => {
    const found = Effect.map(inMainCheckoutAt(judging, folder), (real) => {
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
const firstEndInside = (line: ScreenedLine, judging: Judging) => {
  return Effect.findFirstFilter(Array.getSomes(line.ends), (folder) => {
    return Effect.map(inMainCheckoutAt(judging, folder), Result.fromOption(Function.constVoid));
  });
};

/**
 * How the judged commands of a line reach the main checkout, if they do: the first
 * that runs there (the fix runs it in the worktree's matching folder), else, with
 * `paths: "refuse"`, a path there one names or opens (the fix names the worktree's).
 */
const commandsReaching = Effect.fnUntraced(function* (line: ScreenedLine, commands: readonly Placed[], judging: Judging) {
  const path = yield* Path.Path;
  const inside = yield* firstInMainCheckout(commands, judging);

  if (Option.isSome(inside)) {
    return Option.some<Reaching>({
      fix: commandIn(inside.value.command, worktreeFolder(path, inside.value.folder, judging.checkouts)),
      reached: Reached.Runs({
        command: Array.join(shownWords(inside.value.command.words), ' '),
      }),
    });
  }

  if (judging.options.paths !== 'refuse') {
    return Option.none<Reaching>();
  }

  return yield* pathsReaching(line, Array.map(commands, Struct.get('command')), judging);
});

/**
 * How a line reaches the main checkout, if it does: by a command of it ({@link commandsReaching}), else by leaving the
 * shell there, where the next call starts (the fix moves to the worktree's matching folder).
 */
export const reachingMainCheckout = Effect.fnUntraced(function* (line: ScreenedLine, commands: readonly Placed[], judging: Judging) {
  const path = yield* Path.Path;
  const reaching = yield* commandsReaching(line, commands, judging);

  if (Option.isSome(reaching)) {
    return reaching;
  }

  const ending = yield* firstEndInside(line, judging);

  return Option.map(ending, (folder): Reaching => {
    return {
      fix: moveTo(worktreeFolder(path, folder, judging.checkouts)),
      reached: Reached.Leaves({
        folder,
      }),
    };
  });
});
