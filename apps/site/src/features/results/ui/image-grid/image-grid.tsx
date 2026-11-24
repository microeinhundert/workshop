import { useState } from '@studio/ui/lib/component-atoms.ts';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Array, Function, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { daySections, type ImageSection } from '#src/features/results/model/image-sections.ts';
import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { type OpenedViewer, showImage, viewerStart } from '#src/features/results/model/viewer-start.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.tsx';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.tsx';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';

/**
 * Props of {@link ImageGrid}: the images it lays out, newest first, and whether it sections them by day.
 */
interface ImageGridProps {
  readonly byDay: boolean;
  readonly images: readonly ViewerImage[];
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
 * Props of {@link ImageGridSection}: the section it lays out and what pressing one of its tiles does.
 */
interface ImageGridSectionProps {
  readonly openAt: AtImage;
  readonly section: ImageSection;
}

/**
 * One run of tiles, under its day's label floating as a glass chip over the first row while the run scrolls by.
 */
export const ImageGridSection = (handle: Handle<ImageGridSectionProps>) => {
  return () => {
    const { openAt, section } = handle.props;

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
        <div class={styles.grid}>
          {Array.map(section.entries, (entry) => {
            return <ImageTile image={entry.image} key={imageKey(entry.image)} onOpen={openAt(entry.index)} />;
          })}
        </div>
      </section>
    );
  };
};

/**
 * An edge-to-edge grid of square image tiles, three across on a phone and more as the screen widens, optionally
 * sectioned by day. Pressing a tile opens the full-screen viewer over the grid at that image, where a swipe moves
 * through the grid's other images.
 */
export const ImageGrid = (handle: Handle<ImageGridProps>) => {
  const opened = useState(handle, Option.none<OpenedViewer>());

  /**
   * Opens the viewer at the image at a position of the grid.
   */
  const openAt: AtImage = (index) => {
    return Atom.set(opened.atom, showImage(handle.props.images, index));
  };

  /**
   * Records the image an open viewer was swiped to, so it stays in view when the images around it change.
   */
  const showAt: AtImage = (index) => {
    return Atom.update(opened.atom, (viewer) => {
      return Option.flatMap(viewer, () => {
        return showImage(handle.props.images, index);
      });
    });
  };

  /**
   * Closes the viewer, back to the grid.
   */
  const close = Atom.set(opened.atom, Option.none());

  return () => {
    const { images } = handle.props;

    return (
      <div class={styles.sections}>
        {Array.map(sectionsOf(handle.props), (section) => {
          return <ImageGridSection key={Option.getOrElse(section.label, Function.constant('all'))} openAt={openAt} section={section} />;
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
