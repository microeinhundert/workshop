import { Array, Effect, Option, Record } from 'effect';

import type { Recipes } from '#src/features/recipes/model/recipe.ts';
import { readLedger, stageDigest } from '#src/features/take/api/ledger-file.ts';
import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { recipeDigest } from '#src/features/take/lib/recipe-requests.ts';
import { dueReason } from '#src/features/take/model/ledger.ts';

/**
 * What each of the given pictures would be recorded with if it were
 * taken now; a cut is among them with the picture it is cut from.
 */
export const entriesNow = Effect.fn('entriesNow')(function* (folders: ProjectFolders, recipes: Recipes) {
  const stage = yield* stageDigest(folders);

  return yield* Effect.all(
    Record.map(recipes, (recipe) => {
      return Effect.map(recipeDigest(folders, recipes, recipe), (digest) => {
        return {
          recipe: digest,
          stage,
        };
      });
    }),
    {
      concurrency: 8,
    },
  );
});

/**
 * The pictures that are due, each with the reason.
 */
export const duePictures = Effect.fn('duePictures')(function* (folders: ProjectFolders, recipes: Recipes) {
  const ledger = yield* readLedger(folders);
  const now = yield* entriesNow(folders, recipes);

  const due = Array.map(Record.toEntries(now), ([name, entry]) => {
    return Option.map(dueReason(Record.get(ledger, name), entry), (reason) => {
      return {
        name,
        reason,
      };
    });
  });

  return Array.getSomes(due);
});
