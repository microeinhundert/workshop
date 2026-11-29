import { Route } from '@effect/ui';
import { Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The parameters of a reference image: its generation and the one-based number it has in it.
 */
const REFERENCE_PARAMS = {
  ...GenerationRefSchema.fields,
  imageNumber: Schema.Int,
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
