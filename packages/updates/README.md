# @microeinhundert/updates

What an app needs to bring out new builds of a product and to take them safely: the installation that finds, downloads, checks and unpacks a build and brings newer ones by itself, the signed list of the published builds it reads, and the commands that create the key and sign a build. The package is private and knows no product: an app describes its own.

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

Install it from the app. The installation runs for as long as the scope is open, so open it in a layer:

```ts
import type { VersionInstall } from '@microeinhundert/updates';
import { failureReason, openVersionInstall } from '@microeinhundert/updates/installing';
import { Context, Effect, Layer } from 'effect';

class ViewerInstall extends Context.Service<ViewerInstall, VersionInstall>()('viewer/ViewerInstall') {}

const openInstall = openVersionInstall({
  folder: '/Users/ada/Library/Application Support/Viewer/versions',
  isFitting: ({ platform, protocol }) => {
    return platform === 'darwin-arm64' && protocol === 3;
  },
  onFailed: (failure, purpose) => {
    return Effect.logWarning('viewer_fetch_failed').pipe(Effect.annotateLogs({ purpose, reason: failureReason(failure) }));
  },
  product: VIEWER,
  recordFile: 'version.json',
  source, // an Option of a VersionSource: the list's address and the public key the app is built with
});

const viewerInstallLayer = Layer.effect(ViewerInstall, openInstall);
```

Show `changes` to the person and offer `retry` after a failure. Each time the person starts the product, run `takeNewest` and start the program it gives: that is how a newer Version comes into use. Don't run it where nothing starts, such as on a second press: the newer Version would no longer be shown as ready. Show `updates` somewhere quiet, since nobody has to do anything about them.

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

- `VersionInstall` is the port an app follows an installation through:
  - `changes` streams how far the product is from being installed, as an `InstallState`.
  - `retry` begins again after a failure.
  - `takeNewest` gives the newest installed Version and the path of its program, for whoever starts it now. An update that was ready is in use from then on.
  - `updates` streams how far a newer Version is, as an `UpdateState`.
- `InstallState` is the schema of the state: `Checking`, `Downloading` with the bytes received and the whole size, `Unpacking`, `Installed` with the Version's number, and `Failed` with an `InstallFailure`. It encodes without the cause of a failure.
- `UpdateState` is the schema of the state beside it: `Idle`, `Checking`, `Downloading` with the bytes received, the whole size and the newer Version's number, `Unpacking` and `Ready` with that number, and `Off` where the app has no source. It has no failure: an update that fails leaves the installed Version in use, tells `onFailed` and is tried again.
- `InstallFailure` is one of seven, each an error class of its own:
  - `SourceUnknown`: the app has no source.
  - `SourceUnreachable`: the source did not answer or stopped answering. What has arrived is kept.
  - `VersionListUntrusted`: the file is no signed list, another key signed it, or the product's schema refuses a Version in it. One wrong Version refuses the whole list.
  - `VersionMissing`: no Version in the list fits.
  - `DiskFull`: `missing` says how many bytes have to be freed.
  - `ArchiveDamaged`: the archive is not the one the list names, or cannot be unpacked.
  - `LibraryUnusable`: the folder cannot be read or written, or an attempt crashed.
- `VersionSource` is the schema of where Versions come from: the list's address (HTTPS, or HTTP on this machine) and the public key.
- `Version`, `VersionNumber`, `Platform` and `InnerPath` are the schemas a product is described with. An `InnerPath` never leaves its folder.

### `@microeinhundert/updates/installing`

What works on the machine. It is an entry of its own because it runs only in Node.js.

- `openVersionInstall(settings)` begins an installation. It takes an installed Version that fits, and otherwise fetches the newest one that does. A download that broke off goes on where it stopped. An installed Version is ready without the network. The installation then looks for a newer one, at once and every 4 hours, or after 15 minutes where the source could not be reached, and installs it beside the one in use. The settings:
  - `folder`: the folder the Versions are kept in, for this product alone.
  - `isFitting`: whether the app can use a Version on this machine. The package compares no platform itself.
  - `onFailed`: hears of each failure, with its cause and its `FetchPurpose`: `install` for a Version the person waits for, `update` for a newer one. The state waits for it, so keep it short.
  - `product`: the product.
  - `recordFile`: the name of the file in an installed Version's folder that says which Version it is, as the JSON of the product's schema. Never change it: Versions with a record of another name are not found.
  - `source`: an `Option` of the `VersionSource`.
  - `aroundFetch` (optional): wraps the fetching of a Version, for a trace of your own, and is told its `FetchPurpose` too. An update runs through it only once a newer Version is found, so an app that is open for days traces no look that found nothing.
- `FreeSpace` is the service that says how much room a disk has. `openVersionInstall` needs it, beside Effect's `FileSystem`, `Path`, `HttpClient`, `ChildProcessSpawner` and `Signature`; provide `FreeSpace.layer`.
- `failureReason(failure)` words a failure for a log, without an address or a folder of the person's.

### `@microeinhundert/updates/signing`

The command line of whoever publishes. It is an entry of its own so that no app carries a command line in its bundle.

- `createKeyCommand` is `create-key`: it writes a new Ed25519 private key into a file only its owner reads, prints the public key, and never writes over a file.
- `signingFlags(word, own)` gives the flags of a signing command, worded with what the product is called; the Version's number is `--<word>-version`. `own` holds a flag for each field your product adds, with the field's name as its key. The flag itself may have any name that is not taken.
- `signingHandler(product)` signs a list of one Version and writes it. It reads the size, the unpacked size and the hash off the archive, unpacks it once, and refuses one without the program that starts it. Only the fields of the product's schema are published.

### `@microeinhundert/updates/testing`

Helpers for the tests of an app.

- `offeringSource` starts a source on this machine with a key of its own, and `versionOffer(product)` makes what offers a packaged build there. Its `server` records what was asked for and can hold, break off or refuse an archive; `FIRST_PART` is how much of one arrives before that.
- `bundleFiles(program, text)` gives the files of a stand-in build, large enough to arrive in several pieces, and `packedArchive` packs them.
- `INSTALL_PLATFORM` is the platform an installation runs on. `roomOf(free)` is a disk with as much room as the test says, and `PLENTY` is enough for any build.
- `statesToEnd(install)` collects the states of an attempt; `kindsOf`, `failureOf` and `failureTag` read them. `updatesToReady(install)` collects the states of an update until it is ready, and `updatesToRest(install)` those of a look that ends without one.
- `createSigningKey`, `listVerifier(product)` and `fileSha256` create a key, read a signed list and hash a file, for a test of the signing commands.

## Limits

- The newest installed Version is the one that starts, even where it turns out not to work: nothing goes back to the one before it.
- The Versions before the newest stay on the disk.
- An archive that was damaged at the source is fetched whole again at each look, every 4 hours.
- The HTTP client you provide must not follow redirects by itself, as `NodeHttpClient`'s do not. The installation follows them and checks each address.
- A list is signed by one key, and signing writes a list of one Version.
- An archive is a `.tar.gz`, unpacked with `/usr/bin/tar` as macOS has it.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
