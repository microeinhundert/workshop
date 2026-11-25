import { mutate } from '@studio/ui/lib/atom-mutation.ts';
import { useState } from '@studio/ui/lib/component-atoms.ts';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { type PageAddress, showAddress } from '@studio/ui/lib/page-url.ts';
import { Array, Effect, Function, MutableRef, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { tilePriority } from '#src/features/results/model/image-priority.ts';
import { daySections, type ImageSection } from '#src/features/results/model/image-sections.ts';
import { imageAddress, imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { type OpenedViewer, showImage, viewerStart } from '#src/features/results/model/viewer-start.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.tsx';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.tsx';
import { COLUMN_TILE_SIZES, IMAGE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';

/**
 * How wide a grid runs: as wide as the screen, or in a page's centered column.
 */
type ImageGridWidth = 'column' | 'full';

/**
 * The width a tile is drawn at, by how wide its grid runs.
 */
const TILE_SIZES = {
  column: COLUMN_TILE_SIZES,
  full: IMAGE_TILE_SIZES,
} satisfies Record<ImageGridWidth, string>;

/**
 * Props of {@link ImageGrid}: the images it lays out, newest first, whether it sections them by day, and how wide it
 * runs.
 */
interface ImageGridProps {
  readonly byDay: boolean;
  readonly images: readonly ViewerImage[];
  readonly width: ImageGridWidth;
}

/**
 * The program that acts on the image at a position of the grid: opening the viewer at it, or recording that the
 * viewer shows it.
 */
type AtImage = (index: number) => ComponentProgram;

/**
 * The sections a grid lays out: one per day when it sections by day, otherwise one without a label.
 */
const sectionsOf = (props: ImageGridProps): readonly ImageSection[] => {
  if (props.byDay) {
    return daySections(props.images);
  }

  const entries = Array.map(props.images, (image, index) => {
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

/**
 * Shows an address in the browser, when there is one.
 */
const showSome = (href: Option.Option<string>, history: PageAddress['history']): ComponentProgram => {
  return Option.match(href, {
    onNone: () => {
      return Effect.void;
    },
    onSome: (some) => {
      return mutate(showAddress, {
        history,
        href: some,
      });
    },
  });
};

/**
 * Props of {@link ImageGridSection}: the section it lays out, what pressing one of its tiles does, and how wide its
 * grid runs.
 */
interface ImageGridSectionProps {
  readonly openAt: AtImage;
  readonly section: ImageSection;
  readonly width: ImageGridWidth;
}

/**
 * One run of tiles, under its day's label floating as a glass chip over the first row while the run scrolls by.
 */
const ImageGridSection = (handle: Handle<ImageGridSectionProps>) => {
  return () => {
    const { openAt, section, width } = handle.props;

    return (
      <section class={styles.section}>
        {Option.match(section.label, {
          onNone: Function.constNull,
          onSome: (label) => {
            return (
              <h2 class={styles.label}>
                <span>{label}</span>
              </h2>
            );
          },
        })}
        <div class={styles[width]}>
          {Array.map(section.entries, (entry) => {
            return <ImageTile image={entry.image} key={imageKey(entry.image)} onOpen={openAt(entry.index)} priority={tilePriority(entry.index)} sizes={TILE_SIZES[width]} />;
          })}
        </div>
      </section>
    );
  };
};

/**
 * What the grid's viewer programs share: the grid's images, the open viewer, if any, the page's current address and
 * the grid's own address, remembered when the viewer opens so closing it can show it again.
 */
interface GridViewer {
  readonly address: MutableRef.MutableRef<Option.Option<string>>;
  readonly current: () => string;
  readonly images: () => readonly ViewerImage[];
  readonly opened: Atom.Writable<Option.Option<OpenedViewer>>;
}

/**
 * The viewer state of a grid: its images and the page's address, read from its handle when a program runs.
 */
const gridViewer = (handle: Handle<ImageGridProps>, opened: GridViewer['opened']): GridViewer => {
  return {
    address: MutableRef.make(Option.none<string>()),
    current: () => {
      return handle.frames.top.src;
    },
    images: () => {
      return handle.props.images;
    },
    opened,
  };
};

/**
 * Opens the viewer at the image at a position of the grid, remembering the grid's address and showing the image's.
 */
const openViewer = (viewer: GridViewer): AtImage => {
  return Effect.fnUntraced(function* (index: number) {
    MutableRef.set(viewer.address, Option.some(viewer.current()));
    yield* Atom.set(viewer.opened, showImage(viewer.images(), index));
    yield* showSome(imageAddress(viewer.images(), index), 'replace');
  });
};

/**
 * Records the image an open viewer was swiped to, so it stays in view when the images around it change, and shows
 * its address.
 */
const swipeViewer = (viewer: GridViewer): AtImage => {
  return Effect.fnUntraced(function* (index: number) {
    yield* Atom.update(viewer.opened, (shown) => {
      return Option.flatMap(shown, () => {
        return showImage(viewer.images(), index);
      });
    });
    yield* showSome(imageAddress(viewer.images(), index), 'replace');
  });
};

/**
 * Closes the viewer, back to the grid and its address.
 */
const closeViewer = Effect.fnUntraced(function* (viewer: GridViewer) {
  yield* Atom.set(viewer.opened, Option.none());
  yield* showSome(MutableRef.get(viewer.address), 'replace');
});

/**
 * A grid of square image tiles, three across on a phone and, when it runs edge to edge, more as the screen widens,
 * optionally sectioned by day. Pressing a tile opens the full-screen viewer over the grid at that image, where a swipe moves
 * through the grid's other images. The address names what is on screen without adding to the history: opening the
 * viewer and every swipe show the shown image's own page, so it can be shared or reloaded, and closing it shows the
 * grid's own address again; Back leaves the page as it would without the viewer.
 */
export const ImageGrid = (handle: Handle<ImageGridProps>) => {
  const opened = useState(handle, Option.none<OpenedViewer>());

  const viewer = gridViewer(handle, opened.atom);
  const openAt = openViewer(viewer);
  const showAt = swipeViewer(viewer);
  const close = closeViewer(viewer);

  return () => {
    const { images, width } = handle.props;

    return (
      <div class={styles.sections}>
        {Array.map(sectionsOf(handle.props), (section) => {
          return <ImageGridSection key={Option.getOrElse(section.label, Function.constant('all'))} openAt={openAt} section={section} width={width} />;
        })}
        {Option.match(viewerStart(opened.read(), images), {
          onNone: Function.constNull,
          onSome: (start) => {
            return <ImageViewer images={images} onClose={close} onShow={showAt} start={start} />;
          },
        })}
      </div>
    );
  };
};
