import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path, Record } from 'effect';

import type { Recipe, Recipes } from '#src/features/recipes/model/recipe.ts';
import { readLedger, writeLedger } from '#src/features/take/api/ledger-file.ts';
import { type ComparedPicture, comparisonSheet, docsPicture } from '#src/features/take/api/picture-files.ts';
import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { entriesNow } from '#src/features/take/lib/due-pictures.ts';
import { captureAll } from '#src/features/take/lib/stage-captures.ts';
import { recorded } from '#src/features/take/model/ledger.ts';
import { pictureFile } from '#src/features/take/model/picture-file.ts';
import { captureName } from '#src/features/take/model/sittings.ts';

/**
 * A picture converted for the docs, and the file it goes into.
 */
interface ConvertedPicture extends ComparedPicture {
  readonly file: string;
}

/**
 * The name of the picture whose capture a picture is made from.
 */
const capturedAs = (name: string, recipe: Recipe) => {
  if (recipe.kind !== 'cut') {
    return name;
  }

  return recipe.from;
};

/**
 * Converts the capture of a picture, beside the picture the docs show so far.
 */
const converted = Effect.fnUntraced(function* (folders: ProjectFolders, name: string, recipe: Recipe) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folders.pictures, pictureFile(name, recipe));
  const capture = path.join(folders.captures, `${captureName(capturedAs(name, recipe))}.png`);

  const picture: ConvertedPicture = {
    after: yield* docsPicture(name, capture, recipe),
    before: yield* absentWhenMissing(fileSystem.readFile(file)),
    file,
    name,
  };

  return picture;
});

/**
 * Writes the sheet that shows each picture before and after, then the pictures. Answers with the file of the sheet.
 */
const writePictures = Effect.fnUntraced(function* ({ captures }: ProjectFolders, pictures: readonly ConvertedPicture[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sheet = path.join(captures, 'docs-pictures.png');
  const bytes = yield* comparisonSheet(pictures);

  yield* fileSystem.writeFile(sheet, bytes);
  yield* Effect.forEach(
    pictures,
    ({ after, file }) => {
      return fileSystem.writeFile(file, after);
    },
    {
      concurrency: 4,
      discard: true,
    },
  );

  return sheet;
});

/**
 * Takes the pictures of the given recipes, writes them into the docs and records what they were taken by. Nothing in
 * the docs changes before every one is taken and converted. Answers with the sheet that shows each before and after.
 */
export const takePictures = Effect.fn('takePictures')(function* (folders: ProjectFolders, recipes: Recipes, names: readonly string[]) {
  // Read before the runs, so a change made to the stage meanwhile leaves its pictures due.
  const entries = yield* entriesNow(folders, recipes);

  yield* captureAll(folders, recipes);

  const pictures = yield* Effect.forEach(
    Record.toEntries(recipes),
    ([name, recipe]) => {
      return converted(folders, name, recipe);
    },
    {
      concurrency: 4,
    },
  );

  const sheet = yield* writePictures(folders, pictures);
  const ledger = yield* readLedger(folders);

  yield* writeLedger(folders, recorded(ledger, entries, names));

  return sheet;
});
