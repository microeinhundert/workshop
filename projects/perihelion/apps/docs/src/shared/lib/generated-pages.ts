import { referenceGenerator } from '@microeinhundert/docs/reference-generator';

import { decodeCommandLine } from '#src/shared/model/command-line.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The stage's program that prints the commands of `unreal:remote`, below the stage's workspace.
 */
const PRINTER = 'tooling/print-reference.ts';

/**
 * The generation of the reference pages: `reference` is the command line the stage's printer prints, `generatedPages`
 * the pages generated from it and from the schemas of the stage's client, and `writeGeneratedPages` their writing into
 * a content folder. The stage is an application, which no package may depend on, so its printer is run by its place
 * beside this app.
 */
export const referenceGeneration = referenceGenerator({
  decode: decodeCommandLine,
  entry: () => {
    return import.meta.resolve(`../../../../stage/${PRINTER}`);
  },
  pages: referencePages,
  printer: PRINTER,
  referenceFolder: REFERENCE_FOLDER,
});
