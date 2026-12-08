import { Array, Function, Option, Result } from 'effect';
import { Mime } from 'effect/http';

import { generationKey, imageGeneration, imageKey, imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * The selection with the image added when it was not selected, and without it when it was.
 */
export const toggledSelection = (selection: readonly ImageKey[], key: ImageKey): readonly ImageKey[] => {
  if (Array.contains(selection, key)) {
    return Array.filter(selection, (selected) => {
      return selected !== key;
    });
  }

  return Array.append(selection, key);
};

/**
 * The selection after the image at a position of the listing was pressed: the image toggled, when it is ready, since a
 * generating or failed image has no original to download; otherwise the selection as it was.
 */
export const pressedSelection = (selection: readonly ImageKey[], images: readonly ViewerImage[], index: number): readonly ImageKey[] => {
  return Option.match(Array.get(images, index), {
    onNone: Function.constant(selection),
    onSome: (image) => {
      if (imageState(image) !== 'ready') {
        return selection;
      }

      return toggledSelection(selection, imageKey(image));
    },
  });
};

/**
 * The generations of the selected images the listing still holds, in the listing's order: an image that left the
 * listing since it was selected is not addressed.
 */
export const selectedGenerations = (images: readonly ViewerImage[], selection: readonly ImageKey[]): readonly GenerationRef[] => {
  return Array.filterMap(images, (image) => {
    if (Array.contains(selection, imageKey(image))) {
      return Result.succeed(imageGeneration(image));
    }

    return Result.failVoid;
  });
};

/**
 * The count of images in words.
 */
const selectionNoun = (count: number) => {
  if (count === 1) {
    return '1 image';
  }

  return `${count} images`;
};

/**
 * What the selection bar says of the images selected.
 */
export const selectionSummary = (count: number) => {
  if (count === 0) {
    return 'Select images';
  }

  return `${selectionNoun(count)} selected`;
};

/**
 * The name a downloaded image is saved under: its generation and the extension of its type, `jpg` for one the browser
 * did not tell.
 */
export const downloadFileName = (generation: GenerationRef, mimeType: string) => {
  const extension = Option.getOrElse(Mime.getExtension(mimeType), Function.constant('jpg'));

  return `studio-${generationKey(generation)}.${extension}`;
};

/**
 * What the selection tells of the images a download or a deletion could not finish, none when all went well.
 */
export const unfinishedNotice = (failed: number, verb: 'deleted' | 'downloaded') => {
  if (failed === 0) {
    return Option.none<string>();
  }

  return Option.some(`${selectionNoun(failed)} could not be ${verb}.`);
};

/**
 * The selection after the Select button was pressed: one that starts, empty, while the page does not select images, and
 * none while it does.
 */
export const toggledSelecting = (selection: Option.Option<readonly ImageKey[]>): Option.Option<readonly ImageKey[]> => {
  if (Option.isSome(selection)) {
    return Option.none();
  }

  return Option.some(Array.empty<ImageKey>());
};

/**
 * The selection a deletion leaves: every selected image it did not delete, whether it failed or was never addressed
 * (it is not on the page shown), none once nothing is left.
 */
export const remainingSelection = (selection: readonly ImageKey[], deleted: readonly ImageKey[]): Option.Option<readonly ImageKey[]> => {
  return Option.liftPredicate(Array.difference(selection, deleted), Array.isReadonlyArrayNonEmpty);
};
