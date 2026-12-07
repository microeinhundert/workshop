import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';

/**
 * The address that saves the original of a generation's image, from the Worker, as an attachment.
 */
export const downloadHref = (generation: GenerationRef) => {
  return FileRoute.print(
    FileRoute.Download({
      params: generation,
    }),
  );
};
