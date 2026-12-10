import { Route } from '@effect/ui';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ImageNumberFromDigitsSchema } from '#src/shared/model/image-number.ts';

/**
 * The parameters of a reference image: its generation and the one-based number it has in it, which the route prints as
 * digits and the controller decodes with this same schema.
 */
const REFERENCE_PARAMS = {
  ...GenerationRefSchema.fields,
  imageNumber: ImageNumberFromDigitsSchema,
};

/**
 * The result files of a generation and the reference images it was generated from: the stored image and the original
 * download of each.
 */
export const FileRoute = Route.union({
  Download: Route.make('/download/:draftId/:requestId', {
    params: GenerationRefSchema.fields,
  }),
  Image: Route.make('/image/:draftId/:requestId', {
    params: GenerationRefSchema.fields,
  }),
  ReferenceDownload: Route.make('/download/:draftId/:requestId/references/:imageNumber', {
    params: REFERENCE_PARAMS,
  }),
  ReferenceImage: Route.make('/image/:draftId/:requestId/references/:imageNumber', {
    params: REFERENCE_PARAMS,
  }),
});
