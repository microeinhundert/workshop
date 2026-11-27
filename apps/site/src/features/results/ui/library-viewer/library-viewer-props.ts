import { Schema } from 'effect';

import { ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';

/**
 * Props of the viewer: the images it shows, whether they are the placeholders of a listing still loading or the page
 * held while another loads, the position of the image on screen and whether it is open.
 */
export const LibraryViewerProps = Schema.Struct({
  images: Schema.Array(ViewerImageSchema),
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
  open: Schema.Boolean,
  shown: Schema.Int,
});
