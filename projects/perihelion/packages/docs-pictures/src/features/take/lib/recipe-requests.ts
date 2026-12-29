import { Effect, FileSystem, Option, Path, Schema } from 'effect';

import type { Recipe, RecipeRequest } from '#src/features/recipes/model/recipe.ts';
import { textDigest } from '#src/features/take/api/ledger-file.ts';
import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { requestBody } from '#src/features/take/model/request-body.ts';

/**
 * JSON as the text of a file.
 */
const JsonText = Schema.fromJsonString(Schema.Json);

/**
 * Reads the text of an example.
 */
const decodeExample = Schema.decodeEffect(JsonText);

/**
 * Writes what a picture is taken by as one text.
 */
const encodeSource = Schema.encodeUnknownEffect(JsonText);

/**
 * The bodies of the requests a recipe sends, read from the docs' examples.
 */
export const requestBodies = Effect.fn('requestBodies')(function* ({ examples }: ProjectFolders, requests: readonly RecipeRequest[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.forEach(
    requests,
    Effect.fnUntraced(function* ({ example, parameters }) {
      const text = yield* fileSystem.readFileString(path.join(examples, example));
      const body = yield* decodeExample(text);

      return requestBody(body, Option.fromUndefinedOr(parameters));
    }),
    {
      concurrency: 4,
    },
  );
});

/**
 * The requests a recipe has the stage sent.
 */
const sentRequests = (recipe: Recipe): readonly RecipeRequest[] => {
  if (recipe.kind !== 'stage') {
    return [];
  }

  return recipe.requests;
};

/**
 * The digest of a recipe with the bodies of its requests, which a change to an example the picture shows changes too.
 */
export const recipeDigest = Effect.fn('recipeDigest')(function* (folders: ProjectFolders, recipe: Recipe) {
  const bodies = yield* requestBodies(folders, sentRequests(recipe));

  const source = yield* encodeSource({
    bodies,
    recipe,
  });

  return yield* textDigest(source);
});
