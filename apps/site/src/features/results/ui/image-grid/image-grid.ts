import type { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Array, Option } from 'effect';

import { tilePriority } from '#src/features/results/model/image-priority.ts';
import { gridSections, type ImageSection } from '#src/features/results/model/image-sections.ts';
import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { TileGrid, type TileGridLayout } from '#src/shared/ui/tile-grid/tile-grid.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';

/**
 * The layouts an image grid draws in: every tile layout but the folders of the groups listing.
 */
export type ImageGridLayout = Exclude<TileGridLayout, 'folders'>;

/**
 * Props of {@link ImageGrid}: the images, whether to section them by day, how an image that joins the grid enters, the
 * layout to draw them in and the message opening the image at a position of the grid.
 */
export interface ImageGridProps<Msg> {
  readonly byDay: boolean;
  readonly enter: Enter;
  readonly images: readonly ViewerImage[];
  readonly layout: ImageGridLayout;
  readonly openAt: (index: number) => Msg;
}

/**
 * The section's day as its heading, when the grid sections its images by day.
 */
const ImageGridLabel = <Msg>(h: Html.H<Msg>, section: ImageSection) => {
  return Option.match(section.label, {
    onNone: () => {
      return [];
    },
    onSome: (label) => {
      return [h.h2.class(styles.label).children(h.span.children(label))];
    },
  });
};

/**
 * One section of the grid: its heading, if any, and its images as tiles, the first screen of them loading eagerly.
 */
const ImageGridSection = <Msg>(h: Html.H<Msg>, section: ImageSection, props: ImageGridProps<Msg>) => {
  return h.section
    .key(
      Option.getOrElse(section.label, () => {
        return 'all';
      }),
    )
    .class(styles.section)
    .children(
      ...ImageGridLabel(h, section),
      TileGrid(h, props.layout).children(
        Array.map(section.entries, (entry) => {
          return ImageTile(h, {
            enter: props.enter,
            image: entry.image,
            index: entry.index,
            onOpen: props.openAt(entry.index),
            priority: tilePriority(entry.index),
            sizes: TILE_GRID_SIZES[props.layout],
          });
        }),
      ),
    );
};

/**
 * A grid of images as tiles, in one section or one per day: a presentational view that only reports which image to
 * open; the viewer it opens belongs to the page.
 */
export const ImageGrid = <Msg>(h: Html.H<Msg>, props: ImageGridProps<Msg>) => {
  return h.div.class(styles.sections).children(
    Array.map(gridSections(props.images, props.byDay), (section) => {
      return ImageGridSection(h, section, props);
    }),
  );
};
