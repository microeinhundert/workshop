import { referenceGenerator } from '@microeinhundert/docs/reference-generator';

import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { decodeReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * The generation of the reference pages from release-kit's tooling, which prints the reference from its code: `folder`
 * is the folder of `@microeinhundert/release-kit`, `reference` the reference its printer prints, `generatedPages` the
 * pages generated from it and `writeGeneratedPages` their writing into a content folder. No hand-written page embeds a
 * generated one: the guides link to the reference.
 */
export const referenceGeneration = referenceGenerator({
  decode: decodeReleaseKitReference,
  entry: () => {
    return import.meta.resolve('@microeinhundert/release-kit');
  },
  pages: referencePages,
  printer: 'tooling/reference/print-reference.ts',
  referenceFolder: REFERENCE_FOLDER,
});
