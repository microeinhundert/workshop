import type { Enter } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import type { Option } from 'effect';

import type { Opener } from '#src/features/results/model/viewer-place.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * What a page tells the image grid under its viewer besides the images: how an image that joins the grid enters, and
 * the tile that opened the viewer now covering the grid, if any, which the grid keeps drawn so the viewer's close can
 * give focus back to it, and the images selected while the grid selects them (none while it does not).
 */
export interface ImageGridState {
  readonly enter: Enter;
  readonly opener: Option.Option<Opener>;
  readonly selection: Option.Option<readonly ImageKey[]>;
}

/**
 * The state of an image grid that enters its joining images as `enter` says, keeps the `opener`'s tile drawn and marks
 * the images of the `selection` while it selects.
 */
export const imageGridState = (enter: Enter, opener: Option.Option<Opener>, selection: Option.Option<readonly ImageKey[]>): ImageGridState => {
  return {
    enter,
    opener,
    selection,
  };
};
