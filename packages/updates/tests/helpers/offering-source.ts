import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, MutableRef, Option, Path, Schema } from 'effect';

import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';
import { type VersionServer, versionServer } from '#tests/helpers/version-server.ts';

/**
 * Reads a source as an app is built with it.
 */
const decodeSource = Schema.decodeEffect(VersionSource);

/**
 * A source of Versions on this machine: its server, the file of the private key its lists are signed with, and what an
 * app that trusts it is told.
 */
export interface OfferingSource {
  readonly keyFile: string;
  readonly server: VersionServer;
  readonly source: VersionSource;
}

/**
 * A source that offers nothing yet, for as long as the test's scope is open.
 */
export const offeringSource = Effect.gen(function* () {
  const path = yield* Path.Path;
  const server = yield* versionServer;
  const keyFolder = yield* temporaryDirectory();
  const keyFile = path.join(keyFolder, 'private-key');
  const publicKey = yield* createSigningKey(keyFile);

  const source = yield* decodeSource({
    list: server.address.href,
    publicKey,
  });

  const offering: OfferingSource = {
    keyFile,
    server,
    source,
  };

  return offering;
});

/**
 * Makes what offers a packaged Version of a product on a source's server, in one list signed with the key of a file,
 * the source's own where none is named.
 */
export const versionOffer = <Listed extends Version>(product: Product<Listed>) => {
  const sign = listSigner(product);

  return Effect.fnUntraced(function* (
    { keyFile, server }: Omit<OfferingSource, 'source'>,
    packaged: NamedVersion<Listed> & {
      readonly file: string;
    },
    otherKey?: string,
  ) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const list = yield* sign(otherKey ?? keyFile, packaged, {
      address: Option.none(),
      file: packaged.file,
    });

    const archive = yield* fileSystem.readFile(packaged.file);

    MutableRef.set(server.files, {
      '/list.json': new TextEncoder().encode(list),
      [`/${path.basename(packaged.file)}`]: archive,
    });
  });
};
