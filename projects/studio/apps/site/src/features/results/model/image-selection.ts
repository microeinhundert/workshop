import { Array, Function, Option, Result } from 'effect';
import { Mime } from 'effect/http';

import { generationKey, imageGeneration, imageKey, imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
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
 * What the selection bar says of the images selected.
 */
export const selectionSummary = (count: number) => {
  if (count === 0) {
    return 'Select images';
  }

  return `${countedNoun(count, 'image')} selected`;
};

/**
 * What the delete dialog of the selection says of what it deletes.
 */
export const selectionDeletionDescription = (count: number) => {
  if (count === 1) {
    return 'This deletes the selected image from your library. This cannot be undone.';
  }

  return `This deletes the ${count} selected images from your library. This cannot be undone.`;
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

  return Option.some(`${countedNoun(failed, 'image')} could not be ${verb}.`);
};
