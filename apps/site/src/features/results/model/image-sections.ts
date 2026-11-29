import { Array, Equal, Option } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * An image of a grid and its position among all the grid's images, which the viewer opens at.
 */
export interface GridEntry {
  readonly image: ViewerImage;
  readonly index: number;
}

/**
 * A run of a grid's images made on one day, under the label of that day when it is known.
 */
export interface ImageSection {
  readonly entries: readonly GridEntry[];
  readonly label: Option.Option<string>;
}

/**
 * Whether two entries belong to the same section: they were made on the same day.
 */
const isSameDay = (first: GridEntry, second: GridEntry) => {
  return Equal.equals(first.image.day, second.image.day);
};

/**
 * The section of a run of entries of one day.
 */
const sectionOf = (entries: Array.NonEmptyReadonlyArray<GridEntry>): ImageSection => {
  return {
    entries,
    label: Array.headNonEmpty(entries).image.day,
  };
};

/**
 * Splits images listed newest first into runs of the same day, keeping each image's position in the whole list.
 */
export const daySections = (images: readonly ViewerImage[]): readonly ImageSection[] => {
  const entries = Array.map(images, (image, index) => {
    return {
      image,
      index,
    };
  });

  if (!Array.isReadonlyArrayNonEmpty(entries)) {
    return [];
  }

  return Array.map(Array.groupWith(entries, isSameDay), sectionOf);
};

/**
 * The sections a grid draws its images in: one per day when it groups them by day, and otherwise one unlabelled
 * section holding every image, each entry keeping its place in the whole listing.
 */
export const gridSections = (images: readonly ViewerImage[], byDay: boolean): readonly ImageSection[] => {
  if (byDay) {
    return daySections(images);
  }

  const entries = Array.map(images, (image, index) => {
    return {
      image,
      index,
    };
  });

  return [
    {
      entries,
      label: Option.none(),
    },
  ];
};
