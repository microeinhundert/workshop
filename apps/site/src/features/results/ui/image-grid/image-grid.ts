import type { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/shared/ui/motion/motion.ts';
import { VirtualGrid } from '@studio/ui/shared/ui/virtual-grid/virtual-grid.ts';
import { Array, Function, Option } from 'effect';

import { FIRST_SCREEN_TILES, tilePriority } from '#src/features/results/model/image-priority.ts';
import { type GridEntry, gridSections, type ImageSection } from '#src/features/results/model/image-sections.ts';
import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { tileGridClass, type TileGridLayout } from '#src/shared/ui/tile-grid/tile-grid.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';

/**
 * The layouts an image grid draws in: every tile layout but the folders of the groups listing.
 */
export type ImageGridLayout = Exclude<TileGridLayout, 'folders'>;

/**
 * Props of {@link ImageGrid}: the images, whether to section them by day, how an image that joins the grid enters and
 * the layout to draw them in.
 */
export interface ImageGridProps {
  readonly byDay: boolean;
  readonly enter: Enter;
  readonly images: readonly ViewerImage[];
  readonly layout: ImageGridLayout;
}

/**
 * Options of {@link ImageGrid}: the message opening the image at a position of the grid, and its props.
 */
export interface ImageGridOptions<Msg> {
  readonly onOpen: (index: number) => Msg;
  readonly props: ImageGridProps;
}

/**
 * Options of {@link ImageGridLabel}: the section, as its `props`.
 */
interface ImageGridLabelOptions {
  readonly props: ImageSection;
}

/**
 * Options of {@link ImageGridSection}: the grid's, with the section it draws among its `props`.
 */
interface ImageGridSectionOptions<Msg> {
  readonly onOpen: (index: number) => Msg;
  readonly props: ImageGridProps & {
    readonly section: ImageSection;
  };
}

/**
 * The section's day as its heading, when the grid sections its images by day.
 */
const ImageGridLabel = <Msg>(h: Html.H<Msg>, options: ImageGridLabelOptions) => {
  return Option.match(options.props.label, {
    onNone: Function.constant([]),
    onSome: (label) => {
      return [h.h2.class(styles.label).children(h.span.children(label))];
    },
  });
};

/**
 * The key of an entry's cell: its image's.
 */
const entryKey = (entry: GridEntry) => {
  return imageKey(entry.image);
};

/**
 * What tells a section apart from the grid's others: its day, or `all` for the one section of an unsectioned grid.
 */
const sectionKey = (section: ImageSection) => {
  return Option.getOrElse(section.label, Function.constant('all'));
};

/**
 * The tiles of one section, keyed by the section among the grid's sections, on a virtual grid that draws only the tiles near
 * the visible part of the page and, on the server, the first screen of them, which load eagerly.
 */
const ImageGridTiles = <Msg>(h: Html.H<Msg>, options: ImageGridSectionOptions<Msg>) => {
  const { props } = options;

  return VirtualGrid(h, {
    cell: (entry: GridEntry) => {
      return ImageTile(h, {
        onOpen: options.onOpen(entry.index),
        props: {
          enter: props.enter,
          image: entry.image,
          index: entry.index,
          priority: tilePriority(entry.index),
          sizes: TILE_GRID_SIZES[props.layout],
        },
      });
    },
    key: sectionKey(props.section),
    props: {
      class: tileGridClass(props.layout),
      initialCount: FIRST_SCREEN_TILES,
      items: props.section.entries,
      keyOf: entryKey,
    },
  });
};

/**
 * One section of the grid: its heading, if any, and its images as tiles.
 */
const ImageGridSection = <Msg>(h: Html.H<Msg>, options: ImageGridSectionOptions<Msg>) => {
  const { section } = options.props;

  return h.section
    .key(sectionKey(section))
    .class(styles.section)
    .children(
      ...ImageGridLabel(h, {
        props: section,
      }),
      ImageGridTiles(h, options),
    );
};

/**
 * A grid of images as tiles, in one section or one per day: a presentational view that only reports which image to
 * open; the viewer it opens belongs to the page.
 */
export const ImageGrid = <Msg>(h: Html.H<Msg>, options: ImageGridOptions<Msg>) => {
  return h.div.class(styles.sections).children(
    Array.map(gridSections(options.props.images, options.props.byDay), (section) => {
      return ImageGridSection(h, {
        onOpen: options.onOpen,
        props: {
          ...options.props,
          section,
        },
      });
    }),
  );
};
