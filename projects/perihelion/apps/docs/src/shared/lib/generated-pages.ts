import { referenceGenerator } from '@microeinhundert/docs/reference-generator';

import { decodeCommandLine } from '#src/shared/model/command-line.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The generation of the reference pages: `reference` is the command line the stage's printer prints, `generatedPages`
 * the pages generated from it and from the schemas of the stage's client, and `writeGeneratedPages` their writing into
 * a content folder. The stage is an application, which no package may depend on, so it is found by its place beside
 * this app: its `src/app`, two folders below its workspace, as the generator expects of an entry.
 */
export const referenceGeneration = referenceGenerator({
  decode: decodeCommandLine,
  entry: () => {
    return import.meta.resolve('../../../../stage/src/app');
  },
  pages: referencePages,
  printer: 'tooling/reference/print-reference.ts',
  referenceFolder: REFERENCE_FOLDER,
});
