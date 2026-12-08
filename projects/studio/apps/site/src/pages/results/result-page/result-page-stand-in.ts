import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Option } from 'effect';

import { UNDATED_LABEL, ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';
import { STAND_IN_IDS } from '#src/shared/model/stand-in-ids.ts';

/**
 * The image the page draws while its result loads: a ready image without a preview, named as the result's image is,
 * which its slide draws as the loading slide of the stage, held by the type checker to the schema the viewer shows.
 */
export const STAND_IN_IMAGE = Placeholder.make(ViewerImageSchema, {
  day: Option.none(),
  error: Option.none(),
  favorite: STAND_IN_IDS,
  group: Option.none(),
  imageUrl: Option.none(),
  label: UNDATED_LABEL,
  status: 'Ready',
  viewUrl: Option.none(),
});
