import { String } from 'effect';
import { Flag } from 'effect/cli';

import { PublicKey } from '#src/features/version-list/model/public-key.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * The flags of every command that signs a list anew.
 */
export const LIST_FLAGS = {
  currentKey: Flag.String('current-key').pipe(
    Flag.withSchema(PublicKey),
    Flag.withDescription('The public key that has signed the list as it is, where that is another one than the key that signs it now: name it once to go on with the spare key'),
    Flag.optional,
  ),
  list: Flag.Path('list').pipe(Flag.withDescription('The file of the signed list, which is read, changed and written again under its next number')),
  privateKey: Flag.File('private-key', {
    mustExist: true,
  }).pipe(Flag.withDescription('The file of the private key that signs, as create-key writes it')),
};

/**
 * The flags that say which Version a command is about, for a product called by a word such as `Viewer`. The number is
 * `--viewer-version`, since `--version` is the command line's own.
 */
export const placeFlags = (word: string) => {
  return {
    platform: Flag.String('platform').pipe(Flag.withSchema(Platform), Flag.withDescription(`The kind of machine the ${word} runs on, as Node names its platform and processor: darwin-arm64`)),
    version: Flag.String(`${String.toLowerCase(word)}-version`).pipe(Flag.withSchema(VersionNumber), Flag.withDescription(`The version of the packaged ${word}, such as 1.4.0`)),
  };
};
