import { Function, Match } from 'effect';

import { PreviewImageModel } from '#src/primitives/preview-image/preview-image-messages.ts';

/**
 * What a history entry keeps of a preview: a pause before a retry is left out, since the pause it waits for is not
 * running after Back, so a preview restored mid-pause loads its image again at once.
 */
export const savedPreview = (model: typeof PreviewImageModel.Type): typeof PreviewImageModel.Type => {
  return Match.value(model.phase).pipe(
    Match.when('retrying', () => {
      return PreviewImageModel.make({
        ...model,
        phase: 'loading',
      });
    }),
    Match.orElse(Function.constant(model)),
  );
};
