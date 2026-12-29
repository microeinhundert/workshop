import { Flag } from 'effect/cli';

import { signingFlags, signingWith } from '#src/app/cli/version-signing.ts';
import { appDescriber } from '#src/features/version-list/lib/app-describer.ts';
import { type MacAppProduct, SystemVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * The flags of the signing command of a product that is an app of macOS, for one called by a word such as `Viewer`.
 */
export const appSigningFlags = (word: string) => {
  return signingFlags(word, {
    minimumSystem: Flag.String('minimum-system').pipe(Flag.withSchema(SystemVersion), Flag.withDescription(`The oldest macOS the packaged ${word} runs on, such as 13.0`)),
  });
};

/**
 * Makes the handler of the signing command of a product that is an app of macOS: it adds one packaged Version to the
 * signed list of a file as `signingHandler` does, with the code hash of the app, and refuses an app that says another
 * identifier, version or minimum system of itself.
 */
export const appSigningHandler = (product: MacAppProduct) => {
  return signingWith(product, appDescriber(product));
};
