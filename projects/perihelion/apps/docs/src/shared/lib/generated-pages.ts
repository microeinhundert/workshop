import { referenceGenerator } from '@microeinhundert/docs/reference-generator';

import { decodeCommandLine } from '#src/shared/model/command-line.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The generation of the reference pages: `reference` is what the printer of the stage's command line prints,
 * `generatedPages` the pages generated from it and from the schemas of the stage's client, and `writeGeneratedPages`
 * their writing into a content folder. The package of the command line exports no module that could be resolved by its
 * name, so it is found by its place: its `src/app`, two folders below it, as the generator expects of an entry.
 */
export const referenceGeneration = referenceGenerator({
  decode: decodeCommandLine,
  entry: () => {
    return import.meta.resolve('../../../../../packages/stage-cli/src/app');
  },
  pages: referencePages,
  printer: 'tooling/reference/print-reference.ts',
  referenceFolder: REFERENCE_FOLDER,
});
