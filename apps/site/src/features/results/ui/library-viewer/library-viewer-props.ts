import { Schema } from 'effect';

import { ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';

/**
 * Props of the viewer: the address its back link leads to when it is the page itself, as on a result's page, where
 * a viewer without one opens as a dialog over its grid; the images it shows, whether they are the placeholders of a
 * listing still loading or the page held while another loads, the position of the image on screen and whether it is
 * open.
 */
export const LibraryViewerProps = Schema.Struct({
  back: Schema.optionalKey(Schema.String),
  images: Schema.Array(ViewerImageSchema),
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
  open: Schema.Boolean,
  shown: Schema.Int,
});
