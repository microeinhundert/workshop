import { codeTexts, commandLineProblems, configurationKeyProblems } from '@microeinhundert/docs/generators';
import { Array } from 'effect';

import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * Every name a page of the docs gives that release-kit's code does not have: a command or flag of a `release-kit`
 * command line, or a key of `release.config.ts`. A page that names only what exists has none.
 */
export const unknownDocsNames = (reference: ReleaseKitReference, text: string): readonly string[] => {
  return [
    ...Array.flatMap(codeTexts(text), (code) => {
      return commandLineProblems('release-kit', reference, code);
    }),
    ...configurationKeyProblems(reference.configuration, text),
  ];
};
