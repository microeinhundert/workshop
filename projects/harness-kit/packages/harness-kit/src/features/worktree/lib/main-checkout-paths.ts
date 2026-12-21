import { Array, Effect, Function, Option, Path, Result, String } from 'effect';
import { CommandLine } from 'effect/process';

import { ownFileAt } from '#src/features/worktree/lib/main-checkout-places.ts';
import { type Checkouts, type MainCheckoutCommandsOptions, Reached } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandWith, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { namedPath } from '#src/features/worktree/model/main-checkout-paths.ts';
import type { ScreenedCommand, ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * How a line reaches the main checkout, with the fix that aims it at the worktree.
 */
export interface Reaching {
  readonly fix: string;
  readonly reached: Reached;
}

/**
 * A word of a command that names a path in the main checkout's own files: where it stands among the command's words,
 * the path, resolved, and the word with the worktree's matching path in its place.
 */
interface Naming {
  readonly index: number;
  readonly path: string;
  readonly word: string;
}

/**
 * The paths the words of a command name, each with where its word stands, read with the values the parser knows: a
 * word whose value it cannot know names none.
 */
const namedPaths = (command: ScreenedCommand) => {
  return Array.getSomes(
    Array.map(command.values, (value, index) => {
      return Option.map(
        Option.flatMap(value, (known) => {
          return namedPath(known, command.cwd);
        }),
        (named) => {
          return {
            ...named,
            index,
          };
        },
      );
    }),
  );
};

/**
 * The words of a command that name a path in the main checkout's own files.
 */
const namingWords = Effect.fnUntraced(function* (command: ScreenedCommand, checkouts: Checkouts) {
  const path = yield* Path.Path;

  const owned = yield* Effect.forEach(
    namedPaths(command),
    ({ index, path: named, prefix }) => {
      return Effect.map(
        ownFileAt(checkouts, named),
        Option.map((real): Naming => {
          return {
            index,
            path: real,
            word: String.concat(prefix, worktreeFolder(path, real, checkouts)),
          };
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(owned);
});

/**
 * The words of a command with each word that names a path in the main checkout replaced by the worktree's.
 */
const wordsInWorktree = (command: ScreenedCommand, namings: readonly Naming[]) => {
  return Array.map(command.words, (word, index) => {
    const naming = Array.findFirst(namings, (candidate) => {
      return candidate.index === index;
    });

    return Option.match(naming, {
      onNone: Function.constant(word),
      onSome: ({ word: replaced }) => {
        return replaced;
      },
    });
  });
};

/**
 * The first command that names a path in the main checkout's own files, with the same command on the worktree's paths
 * as the fix.
 */
const namingMainCheckout = Effect.fnUntraced(function* (commands: readonly ScreenedCommand[], checkouts: Checkouts) {
  const found = yield* Effect.findFirstFilter(commands, (command) => {
    return Effect.map(namingWords(command, checkouts), (namings) => {
      if (!Array.isReadonlyArrayNonEmpty(namings)) {
        return Result.failVoid;
      }

      return Result.succeed({
        command,
        namings,
      });
    });
  });

  return Option.map(found, ({ command, namings }): Reaching => {
    return {
      fix: commandWith(command, wordsInWorktree(command, namings)),
      reached: Reached.Names({
        command: CommandLine.display(command.words),
        path: Array.headNonEmpty(namings).path,
      }),
    };
  });
});

/**
 * The first file in the main checkout's own files a redirection of the line opens, with the worktree's file as the fix.
 */
const openingMainCheckout = Effect.fnUntraced(function* (files: readonly string[], checkouts: Checkouts) {
  const path = yield* Path.Path;

  const found = yield* Effect.findFirstFilter(files, (file) => {
    return Effect.map(ownFileAt(checkouts, file), Result.fromOption(Function.constVoid));
  });

  return Option.map(found, (real): Reaching => {
    return {
      fix: `redirect to ${worktreeFolder(path, real, checkouts)} instead`,
      reached: Reached.Opens({
        path: real,
      }),
    };
  });
});

/**
 * What looking for paths in the main checkout reads: the checkouts, and whether the options refuse such a path.
 */
interface PathsScope {
  readonly checkouts: Checkouts;
  readonly paths: MainCheckoutCommandsOptions['paths'];
}

/**
 * How the judged commands of a line reach the main checkout's own files by a path, with `paths: "refuse"`: the first
 * that names one as an argument, else the first redirection that opens one.
 */
export const pathsReaching = Effect.fnUntraced(function* (line: ScreenedLine, judged: readonly ScreenedCommand[], { checkouts, paths }: PathsScope) {
  if (paths !== 'refuse') {
    return Option.none<Reaching>();
  }

  const named = yield* namingMainCheckout(judged, checkouts);

  if (Option.isSome(named)) {
    return named;
  }

  return yield* openingMainCheckout(line.files, checkouts);
});
