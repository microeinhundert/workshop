import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Console, Effect, type Option, String } from 'effect';
import { type Command, Flag } from 'effect/cli';

import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { SourceAddress } from '#src/features/version-list/model/version-source.ts';
import { Platform, type Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * The flags of a product's signing command, for a product called by a word such as `Viewer`, with a flag for each field
 * the product's Version has of its own, under the field's name. The number of the Version is `--viewer-version`, since
 * `--version` is the command line's own. What is published and what the command is told of its files lie apart, so no
 * field of a product can take the place of a file.
 */
export const signingFlags = <const Own extends Command.Command.Config>(word: string, own: Own) => {
  return {
    files: {
      archive: Flag.File('archive', {
        mustExist: true,
      }).pipe(Flag.withDescription(`The .tar.gz of the packaged ${word}, to be published as it is`)),
      archiveAddress: Flag.String('archive-address').pipe(
        Flag.withSchema(SourceAddress),
        Flag.withDescription('The full address the archive is published at, which is not asked for anything here (default: beside the list, under the name of its file)'),
        Flag.optional,
      ),
      list: Flag.Path('list').pipe(Flag.withDescription('The file the signed list is written into')),
      privateKey: Flag.File('private-key', {
        mustExist: true,
      }).pipe(Flag.withDescription('The file of the private key, as create-key writes it')),
    },
    named: {
      ...own,
      platform: Flag.String('platform').pipe(Flag.withSchema(Platform), Flag.withDescription(`The kind of machine the ${word} runs on, as Node names its platform and processor: darwin-arm64`)),
      version: Flag.String(`${String.toLowerCase(word)}-version`).pipe(Flag.withSchema(VersionNumber), Flag.withDescription(`The version of the packaged ${word}, such as 1.4.0`)),
    },
  };
};

/**
 * What a signing command is told, by {@link signingFlags}.
 */
interface SigningInput<Listed extends Version> {
  /**
   * The files it reads and writes, and the address the archive is published at.
   */
  readonly files: {
    readonly archive: string;
    readonly archiveAddress: Option.Option<URL>;
    readonly list: string;
    readonly privateKey: string;
  };
  /**
   * What it publishes of the Version, beside what it reads off the archive.
   */
  readonly named: NamedVersion<Listed>;
}

/**
 * Makes the handler of a product's signing command, which signs a list that names one packaged Version, and writes it
 * into a file.
 */
export const signingHandler = <Listed extends Version>(product: Product<Listed>) => {
  const signList = listSigner(product);

  return Effect.fn('writeSignedList')(function* ({ files, named }: SigningInput<Listed>) {
    const signed = yield* signList(files.privateKey, named, {
      address: files.archiveAddress,
      file: files.archive,
    });

    yield* writeFileAtomic(files.list, signed);
    yield* Console.log(`signed ${files.list}`);
  });
};
