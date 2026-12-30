import { Array, Effect, Function, Match, Option, Record } from 'effect';

import type { Recipe, Recipes } from '#src/features/recipes/model/recipe.ts';
import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { captureOpening, captureShow, captureWarning, runSitting } from '#src/features/take/api/unreal-runs.ts';
import { requestBodies } from '#src/features/take/lib/recipe-requests.ts';
import { sittingsOf, type StagePicture } from '#src/features/take/model/sittings.ts';

/**
 * A picture with the bodies of its requests, none where it is not one of a sitting.
 */
const stagePicture = Effect.fnUntraced(function* (folders: ProjectFolders, name: string, recipe: Recipe) {
  if (recipe.kind !== 'stage') {
    return Option.none<StagePicture>();
  }

  const picture: StagePicture = {
    bodies: yield* requestBodies(folders, recipe.requests),
    name,
    recipe,
  };

  return Option.some(picture);
});

/**
 * Takes the picture of a recipe that no sitting takes, and nothing for the others.
 */
const captureAlone = (folders: ProjectFolders, name: string, recipe: Recipe) => {
  return Match.value(recipe).pipe(
    Match.discriminator('kind')('opening', (opening) => {
      return captureOpening(folders, name, opening);
    }),
    Match.discriminator('kind')('show', (show) => {
      return captureShow(folders, name, show);
    }),
    Match.discriminator('kind')('warning', (warning) => {
      return captureWarning(folders, name, warning);
    }),
    Match.orElse(Function.constant(Effect.void)),
  );
};

/**
 * The pictures of the given recipes that a sitting takes.
 */
const stagePictures = Effect.fnUntraced(function* (folders: ProjectFolders, recipes: Recipes) {
  const pictures = yield* Effect.forEach(
    Record.toEntries(recipes),
    ([name, recipe]) => {
      return stagePicture(folders, name, recipe);
    },
    {
      concurrency: 4,
    },
  );

  return Array.getSomes(pictures);
});

/**
 * Takes the captures the given recipes ask of the stage, one run after
 * the other: the sittings, then each picture that is a run of its own.
 */
export const captureAll = Effect.fn('captureAll')(function* (folders: ProjectFolders, recipes: Recipes) {
  const pictures = yield* stagePictures(folders, recipes);

  yield* Effect.forEach(
    sittingsOf(pictures),
    (sitting) => {
      return runSitting(folders, sitting);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
  yield* Effect.forEach(
    Record.toEntries(recipes),
    ([name, recipe]) => {
      return captureAlone(folders, name, recipe);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
