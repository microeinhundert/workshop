import { spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Function, HashMap, Option, Path, Result, String } from 'effect';

import { ownFileAt, type Placing } from '#src/features/worktree/lib/main-checkout-places.ts';
import { Reached } from '#src/features/worktree/model/main-checkout-commands.ts';
import { commandWith, worktreeFolder } from '#src/features/worktree/model/main-checkout-fix.ts';
import { namedPath } from '#src/features/worktree/model/named-path.ts';
import { shownWords } from '#src/shared/model/printed-text.ts';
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
 * What reading a word of a command for a path costs beside the characters of the folder it may climb from, in the units
 * of a line's meter.
 */
const WORD_COST = 32;

/**
 * The words of a command that name a path in the main checkout's own files; none once judging the line reached a bound.
 */
const namingWords = Effect.fnUntraced(function* (command: ScreenedCommand, placing: Placing) {
  const path = yield* Path.Path;
  const folder = Option.getOrElse(command.cwd, Function.constant(''));

  if (!spend(placing.meter, command.values.length * (WORD_COST + folder.length), 'judging')) {
    return [];
  }

  const owned = yield* Effect.forEach(
    namedPaths(command),
    ({ index, path: named, prefix }) => {
      return Effect.map(
        ownFileAt(placing, named),
        Option.map((real): Naming => {
          return {
            index,
            path: real,
            word: String.concat(prefix, worktreeFolder(path, real, placing.checkouts)),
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
  const replaced = HashMap.fromIterable(
    Array.map(namings, ({ index, word }): readonly [number, string] => {
      return [index, word];
    }),
  );

  return Array.map(command.words, (word, index) => {
    return Option.getOrElse(HashMap.get(replaced, index), Function.constant(word));
  });
};

/**
 * The first command that names a path in the main checkout's own files, with the same command on the worktree's paths
 * as the fix.
 */
const namingMainCheckout = Effect.fnUntraced(function* (commands: readonly ScreenedCommand[], placing: Placing) {
  const found = yield* Effect.findFirstFilter(commands, (command) => {
    return Effect.map(namingWords(command, placing), (namings) => {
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
        command: Array.join(shownWords(command.words), ' '),
        path: Array.headNonEmpty(namings).path,
      }),
    };
  });
});

/**
 * The first file in the main checkout's own files a redirection of the line opens, with the worktree's file as the fix.
 */
const openingMainCheckout = Effect.fnUntraced(function* (files: readonly string[], placing: Placing) {
  const path = yield* Path.Path;

  const found = yield* Effect.findFirstFilter(files, (file) => {
    return Effect.map(ownFileAt(placing, file), Result.fromOption(Function.constVoid));
  });

  return Option.map(found, (real): Reaching => {
    return {
      fix: `redirect to ${worktreeFolder(path, real, placing.checkouts)} instead`,
      reached: Reached.Opens({
        path: real,
      }),
    };
  });
});

/**
 * How the judged commands of a line reach the main checkout's own files by a path: the first that names one as an
 * argument, else the first redirection that opens one.
 */
export const pathsReaching = Effect.fnUntraced(function* (line: ScreenedLine, judged: readonly ScreenedCommand[], placing: Placing) {
  const named = yield* namingMainCheckout(judged, placing);

  if (Option.isSome(named)) {
    return named;
  }

  return yield* openingMainCheckout(line.files, placing);
});
