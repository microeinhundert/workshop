import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, MutableRef, Option, Path, Schema } from 'effect';

import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { createSigningKey, readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import { versionDescriber } from '#src/features/version-list/lib/version-describer.ts';
import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { type VersionServer, versionServer } from '#tests/helpers/version-server.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * Reads a source as an app is built with it.
 */
const decodeSource = Schema.decodeEffect(VersionSource);

/**
 * A source of Versions on this machine: its server, the files of the private keys an app that trusts it takes a list
 * from, the one in use and the spare one, the number of its last list, and what that app is told.
 */
export interface OfferingSource {
  readonly keyFile: string;
  readonly sequence: MutableRef.MutableRef<number>;
  readonly server: VersionServer;
  readonly source: VersionSource;
  readonly spareKeyFile: string;
}

/**
 * A source that offers nothing yet, for as long as the test's scope is open.
 */
export const offeringSource = Effect.gen(function* () {
  const path = yield* Path.Path;
  const server = yield* versionServer;
  const keyFolder = yield* temporaryDirectory();
  const keyFile = path.join(keyFolder, 'private-key');
  const spareKeyFile = path.join(keyFolder, 'spare-private-key');
  const publicKey = yield* createSigningKey(keyFile);
  const sparePublicKey = yield* createSigningKey(spareKeyFile);

  const source = yield* decodeSource({
    list: server.address.href,
    publicKeys: [publicKey, sparePublicKey],
  });

  const offering: OfferingSource = {
    keyFile,
    sequence: MutableRef.make(0),
    server,
    source,
    spareKeyFile,
  };

  return offering;
});

/**
 * Serves a list and the archive it names, and nothing else.
 */
const serveOffer = Effect.fnUntraced(function* ({ files }: VersionServer, list: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const archive = yield* fileSystem.readFile(file);

  MutableRef.set(files, {
    '/list.json': new TextEncoder().encode(list),
    [`/${path.basename(file)}`]: archive,
  });
});

/**
 * Makes what offers a packaged Version of a product on a source's server, as the only one of the source's next list,
 * which is signed with the key of a file: the source's own where none is named.
 */
export const versionOffer = <Listed extends Version>(product: Product<Listed>) => {
  const describe = versionDescriber(product);
  const sign = listSigner(product);

  return Effect.fnUntraced(
    function* (
      { keyFile, sequence, server }: Pick<OfferingSource, 'keyFile' | 'sequence' | 'server'>,
      packaged: NamedVersion<Listed> & {
        readonly file: string;
      },
      otherKey?: string,
    ) {
      const key = yield* readSigningKey(otherKey ?? keyFile);

      const version = yield* describe(packaged, {
        address: Option.none(),
        file: packaged.file,
      });

      const list = yield* sign(key, {
        sequence: MutableRef.incrementAndGet(sequence),
        versions: [version],
      });

      yield* serveOffer(server, list, packaged.file);
    },
    Effect.provideService(AppSeal, WHOLE_SEAL),
  );
};
