import type { Html } from '@effect/ui/html';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { VirtualGrid, type VirtualGridKeep } from '@microeinhundert/studio-ui/shared/ui/virtual-grid/virtual-grid.ts';
import { Array, Function, Option } from 'effect';

import { FIRST_SCREEN_TILES, tilePriority } from '#src/features/results/model/image-priority.ts';
import { type GridEntry, gridSections, type ImageSection, sectionKeys } from '#src/features/results/model/image-sections.ts';
import { tileEnter } from '#src/features/results/model/tile-enter.ts';
import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import type { Opener } from '#src/features/results/model/viewer-place.ts';
import type { ImageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { tileGridClass, type TileGridLayout } from '#src/shared/ui/tile-grid/tile-grid.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';

/**
 * The layouts an image grid draws in: every tile layout but the folders of the groups listing.
 */
export type ImageGridLayout = Exclude<TileGridLayout, 'folders'>;

/**
 * Props of {@link ImageGrid}: the images, whether to section them by day, the layout to draw them in and the state the
 * page gives the grid.
 */
export interface ImageGridProps {
  readonly byDay: boolean;
  readonly images: readonly ViewerImage[];
  readonly layout: ImageGridLayout;
  readonly state: ImageGridState;
}

/**
 * Options of {@link ImageGrid}: the message opening the image at a position of the grid, and its props.
 */
export interface ImageGridOptions<Msg> {
  readonly onOpen: (index: number) => Msg;
  readonly props: ImageGridProps;
}

/**
 * Options of {@link ImageGridLabel}.
 */
interface ImageGridLabelOptions {
  /**
   * The section.
   */
  readonly props: ImageSection;
}

/**
 * Options of {@link ImageGridSection}.
 */
interface ImageGridSectionOptions<Msg> {
  /**
   * The key telling the section apart from the grid's others.
   */
  readonly key: string;
  /**
   * The grid's message that opens an image at its position.
   */
  readonly onOpen: (index: number) => Msg;
  /**
   * The grid's props and the section it draws.
   */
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
      return [
        h.h2.class(styles.label).children(
          Chip(h, {
            element: h.span.class(styles.day),
            props: {
              label,
              size: 'compact',
              tone: 'glass',
            },
          }),
        ),
      ];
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
 * Whether the entry's image is selected, none while the grid does not select images.
 */
const selectedIn = (state: ImageGridState, entry: GridEntry) => {
  return Option.map(state.selection, (selection) => {
    return Array.contains(selection, entryKey(entry));
  });
};

/**
 * The cell the section keeps drawn: the opener's tile, when the section holds it, under the opening it was kept for.
 */
const keptTile = (section: ImageSection, opener: Option.Option<Opener>): Option.Option<VirtualGridKeep> => {
  return Option.map(opener, ({ image, isClosing, opening }) => {
    return {
      id: opening,
      key: image,
      refocus: isClosing,
    };
  }).pipe(
    Option.filter(({ key }) => {
      return Array.some(section.entries, (entry) => {
        return entryKey(entry) === key;
      });
    }),
  );
};

/**
 * The tiles of one section, keyed by the section among the grid's sections, on a virtual grid that draws only the tiles near
 * the visible part of the page and, on the server, the first screen of them, which load eagerly. The section holding the opener's tile keeps it drawn, and a tile that
 * the scroll brings into range does not enter.
 */
const ImageGridTiles = <Msg>(h: Html.H<Msg>, options: ImageGridSectionOptions<Msg>) => {
  const { props } = options;
  const { state } = props;

  return VirtualGrid(h, {
    cell: (entry: GridEntry, { isScrolling }) => {
      return ImageTile(h, {
        onOpen: options.onOpen(entry.index),
        props: {
          enter: tileEnter(state.enter, isScrolling),
          image: entry.image,
          index: entry.index,
          priority: tilePriority(entry.index),
          returnsFocus: Option.exists(state.opener, (opener) => {
            return opener.image === entryKey(entry);
          }),
          selected: selectedIn(state, entry),
          sizes: TILE_GRID_SIZES.get(props.layout),
        },
      });
    },
    key: options.key,
    props: {
      class: tileGridClass(props.layout),
      initialCount: FIRST_SCREEN_TILES,
      items: props.section.entries,
      keep: keptTile(props.section, state.opener),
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
    .key(options.key)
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
  const sections = gridSections(options.props.images, options.props.byDay);

  return h.div.class(styles.sections).children(
    Array.map(Array.zip(sections, sectionKeys(sections)), ([section, key]) => {
      return ImageGridSection(h, {
        key,
        onOpen: options.onOpen,
        props: {
          ...options.props,
          section,
        },
      });
    }),
  );
};
