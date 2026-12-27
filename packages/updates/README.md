# @microeinhundert/updates

What an app needs to bring out new builds of a product and to take them safely: a signed list of the published builds, its reading against a trusted key, and the commands that create the key and sign a build. The package is private and knows no product: an app describes its own.

A **Version** is one downloadable build of a product, named by a Semantic Version. The **Version list** is the signed text that names each Version's archive, size and hash.

## Usage

Describe the product. `Version` holds what every product has; add the fields only yours has, and say which program starts it:

```ts
import { InnerPath, type Product, Version } from '@microeinhundert/updates';
import { Schema, Struct } from 'effect';

const ViewerVersion = Version.mapFields(
  Struct.assign({
    program: InnerPath,
    protocol: Schema.Int,
  }),
);

type ViewerVersion = typeof ViewerVersion.Type;

const VIEWER: Product<ViewerVersion> = {
  executableOf: ({ program }) => {
    return program;
  },
  version: ViewerVersion,
};
```

A product without fields of its own uses `Version` itself.

Read a list in the app. The Versions come back with your fields, typed and checked:

```ts
import { listVerifier } from '@microeinhundert/updates';
import { Effect } from 'effect';

const verifyList = listVerifier(VIEWER);

const readVersions = Effect.gen(function* () {
  // text: the file at the list's address; source: a VersionSource with the public key the app is built with
  const versions = yield* verifyList(text, source);
});
```

Give whoever publishes the product a command line:

```ts
import { createKeyCommand, signingFlags, signingHandler } from '@microeinhundert/updates/signing';
import { Command, Flag } from 'effect/cli';

const signViewerCommand = Command.make(
  'sign-viewer-version',
  signingFlags('Viewer', {
    program: Flag.String('program').pipe(Flag.withSchema(InnerPath)),
    protocol: Flag.Int('protocol'),
  }),
  signingHandler(VIEWER),
);

const command = Command.make('viewer').pipe(Command.withSubcommands([createKeyCommand, signViewerCommand]));
```

## Reference

### `@microeinhundert/updates`

This entry can be bundled for a page.

- `listVerifier(product)` makes the reader of the product's list. It needs a `Signature` service, reads nothing of the list before its Ed25519 signature holds, and fails with `VersionListUntrusted` for a file that is no signed list, a signature of another key and a Version the product's schema refuses. One wrong Version refuses the whole list.
- `VersionSource` is the schema of where Versions come from: the list's address (HTTPS, or HTTP on this machine) and the public key. `mayLeadTo(list, address)` says whether a source may send the app on to an address: only to a safe one, and from another machine never to a program on this one.
- `Version`, `VersionNumber`, `Platform` and `InnerPath` are the schemas a product is described with. An `InnerPath` never leaves its folder.
- `SourceFault` says in words what was wrong with something a source sent, as the cause of a failure.

### `@microeinhundert/updates/installing`

What handles an archive on the machine. It is an entry of its own because it runs only in Node.js.

- `unpackArchive(archive, folder)` unpacks a `.tar.gz` with its modes and links. It fails with `UnpackingRefused` where the archive is at fault, `UnpackingRanOutOfSpace` where the disk is full and `UnpackingUnfinished` where the program that unpacks could not run to its end, which says nothing about the archive.
- `holdsFile(folder, path)` says whether an unpacked archive holds a file.
- `fileSha256(file)` hashes a file of any size without holding it in memory.

### `@microeinhundert/updates/signing`

The command line of whoever publishes. It is an entry of its own so that no app carries a command line in its bundle.

- `createKeyCommand` is `create-key`: it writes a new Ed25519 private key into a file only its owner reads, prints the public key, and never writes over a file.
- `signingFlags(word, own)` gives the flags of a signing command, worded with what the product is called; the Version's number is `--<word>-version`. `own` holds a flag for each field your product adds, with the field's name as its key. The flag itself may have any name that is not taken.
- `signingHandler(product)` signs a list of one Version and writes it. It reads the size, the unpacked size and the hash off the archive, unpacks it once, and refuses one without the program that starts it. Only the fields of the product's schema are published.

### `@microeinhundert/updates/testing`

Helpers for the tests of an app: `packedArchive` makes the archive of a stand-in build, `createSigningKey` and `listSigner(product)` create a key and sign a list as the commands do, and `signedAsIs` signs Versions the command would refuse.

## Limits

- It fetches nothing: the app downloads the list and the archives.
- A list is signed by one key, and signing writes a list of one Version.
- `unpackArchive` runs `/usr/bin/tar`, as macOS has it.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
