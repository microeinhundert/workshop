import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, MutableRef, Option, Path, Record, Schema } from 'effect';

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
 * What of a source its next list is made with.
 */
type ListingSource = Pick<OfferingSource, 'keyFile' | 'sequence' | 'server'>;

/**
 * The bytes of a list as a server sends them.
 */
const LIST_TEXT = new TextEncoder();

/**
 * Makes what signs the next list of a source, which names these Versions alone, and gives the bytes of its file.
 */
const nextList = <Listed extends Version>(product: Product<Listed>) => {
  const sign = listSigner(product);

  return Effect.fnUntraced(function* ({ keyFile, sequence }: Pick<OfferingSource, 'keyFile' | 'sequence'>, versions: readonly Listed[]) {
    const key = yield* readSigningKey(keyFile);

    const list = yield* sign(key, {
      sequence: MutableRef.incrementAndGet(sequence),
      versions,
    });

    return LIST_TEXT.encode(list);
  });
};

/**
 * Makes what serves a source's next list, which names these Versions alone. The archives stay as they are.
 */
export const listOffer = <Listed extends Version>(product: Product<Listed>) => {
  const signNext = nextList(product);

  return Effect.fnUntraced(function* (source: ListingSource, versions: readonly Listed[]) {
    const list = yield* signNext(source, versions);

    MutableRef.update(source.server.files, Record.set('/list.json', list));
  });
};

/**
 * Makes what offers a packaged Version of a product on a source's server, and gives what the source's next list says of
 * it. The list names nothing beside it but what a test has it name, and the archives of earlier ones are gone.
 */
export const versionOffer = <Listed extends Version>(product: Product<Listed>) => {
  const describe = versionDescriber(product);
  const signNext = nextList(product);

  return Effect.fnUntraced(
    function* (
      source: ListingSource,
      packaged: NamedVersion<Listed> & {
        readonly file: string;
      },
      beside: readonly Listed[] = [],
    ) {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const version = yield* describe(packaged, {
        address: Option.none(),
        file: packaged.file,
      });

      const archive = yield* fileSystem.readFile(packaged.file);
      const list = yield* signNext(source, [version, ...beside]);

      MutableRef.set(source.server.files, {
        '/list.json': list,
        [`/${path.basename(packaged.file)}`]: archive,
      });

      return version;
    },
    Effect.provideService(AppSeal, WHOLE_SEAL),
  );
};
