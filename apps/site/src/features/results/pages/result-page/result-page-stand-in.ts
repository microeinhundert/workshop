import { Placeholder } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Option } from 'effect';

import { UNDATED_LABEL, ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The image the page draws while its result loads: a ready image without a preview, named as the result's image is,
 * which its slide draws as the loading slide of the stage, held by the type checker to the schema the viewer shows.
 */
export const STAND_IN_IMAGE = Placeholder.make(ViewerImageSchema, {
  day: Option.none(),
  favorite: {
    draftId: DraftIdSchema.make('stand-in'),
    requestId: RequestIdSchema.make('stand-in'),
  },
  imageUrl: Option.none(),
  label: UNDATED_LABEL,
  status: 'Ready',
  viewUrl: Option.none(),
});
