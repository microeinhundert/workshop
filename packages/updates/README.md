# @microeinhundert/updates

What an app needs to bring out new builds of a product and to take them safely: the installation that finds, downloads, checks and unpacks a build and brings newer ones by itself, the same for a newer build of the app itself, the signed list of the published builds it reads, and the commands that create the key and sign a build. The package is private and knows no product: an app describes its own.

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
  identifier: 'com.example.viewer', // names the product in its Version list; never change it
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
  onRefused: (version) => {
    return Effect.logWarning('viewer_set_aside').pipe(Effect.annotateLogs({ version }));
  },
  product: VIEWER,
  recordFile: 'version.json',
  source, // an Option of a VersionSource: the list's address and the public keys the app is built with
});

const viewerInstallLayer = Layer.effect(ViewerInstall, openInstall);
```

Show `changes` to the person and offer `retry` after a failure. Show `updates` somewhere quiet, since nobody has to do anything about them.

Each time the person starts the product, take the `starter` and give its `run` what starts your program. You say how the start goes, and the installation decides which Version it is:

```ts
const startViewer = Effect.gen(function* () {
  const { starter } = yield* ViewerInstall;
  const viewer = yield* Effect.flatMap(starter, Effect.fromOption);

  yield* viewer.run(({ begun, executable, failed, working }) => {
    return Effect.gen(function* () {
      yield* begun;

      const program = yield* Effect.tapError(spawnViewer(executable), () => {
        return failed;
      });

      yield* Effect.forkChild(Effect.andThen(program.isReady, working));
      const { exitCode } = yield* program.hasEnded;

      if (exitCode !== 0) {
        yield* failed; // It says nothing against one that has worked.
      }
    });
  });
});
```

- Run `begun` once the program is about to start, and not where nothing starts, such as while another program holds its port.
- Run `working` as soon as the program does what it is for. A Version that has worked is never set aside.
- Run `failed` where the program ended by itself with a fault before that. The Version is refused, and `run` goes on with the one that worked before it.
- Say nothing where the start was ended from outside: the person cancelled it or closed the window, or your app quit. The first such end in a row counts for nothing, and the second one refuses the Version.
- End the effect only once the program has ended: the folder of a Version stays for that long.

Give whoever publishes the product a command line:

```ts
import { createKeyCommand, removalFlags, removalHandler, signingFlags, signingHandler } from '@microeinhundert/updates/signing';
import { Command, Flag } from 'effect/cli';

const signViewerCommand = Command.make(
  'sign-viewer-version',
  signingFlags('Viewer', {
    program: Flag.String('program').pipe(Flag.withSchema(InnerPath)),
    protocol: Flag.Int('protocol'),
  }),
  signingHandler(VIEWER),
);

const removeViewerCommand = Command.make('remove-viewer-version', removalFlags('Viewer'), removalHandler(VIEWER));

const command = Command.make('viewer').pipe(Command.withSubcommands([createKeyCommand, signViewerCommand, removeViewerCommand]));
```

A product that is itself an app of macOS, such as the app that installs the others, is described by its bundle identifier and its name:

```ts
import { macAppProduct } from '@microeinhundert/updates';
import { appSigningFlags, appSigningHandler } from '@microeinhundert/updates/signing';

const SHELF = macAppProduct({
  identifier: 'com.example.shelf', // the CFBundleIdentifier of the app; never change it
  name: 'Shelf', // Shelf.app, started by its program Shelf
});

const signShelfCommand = Command.make('sign-shelf-version', appSigningFlags('Shelf'), appSigningHandler(SHELF));
```

Have such an app bring newer Versions of itself. Ask `startApp` what to do as the app starts, once you know that no other process of it runs and before it opens a window. It says `Leave` where a newer Version takes the place of the app: quit then, and that one opens by itself. Otherwise open, and give what it said to the update:

```ts
import { type AppUpdate, Platform, VersionNumber } from '@microeinhundert/updates';
import { failureReason } from '@microeinhundert/updates/installing';
import { AppManifest, type AppOpening, AppSeal, AppStart, type AppStartSettings, openAppUpdate, startApp } from '@microeinhundert/updates/mac-app';

const settings: AppStartSettings = {
  app: {
    bundle: Option.some('/Applications/Shelf.app'), // none while a developer runs it outside an app
    platform: Platform.make('darwin-arm64'),
    system: '27.3.1',
    version: VersionNumber.make('1.4.0'),
  },
  folder: '/Users/ada/Library/Application Support/Shelf/shelf',
  product: SHELF,
  source,
};

class ShelfUpdate extends Context.Service<ShelfUpdate, AppUpdate>()('shelf/ShelfUpdate') {}

const shelfUpdateLayer = (opening: AppOpening) => {
  const openUpdate = openAppUpdate({
    ...settings,
    applications: Option.some({ home: '/Users/ada/Applications', shared: '/Applications' }),
    args: process.argv,
    onFailed: (failure) => {
      return Effect.logWarning('shelf_update_failed').pipe(Effect.annotateLogs({ reason: failureReason(failure) }));
    },
    opening,
    quit: quitShelf, // such as Electron's `app.quit()` in an `Effect.sync`
  });

  return Layer.effect(ShelfUpdate, openUpdate);
};

const runShelf = Effect.gen(function* () {
  const start = yield* startApp(settings);

  if (AppStart.$is('Open')(start)) {
    yield* openShelf.pipe(Effect.provide(shelfUpdateLayer(start)));
  }
}).pipe(Effect.provide([AppManifest.layerNoDeps, AppSeal.layerNoDeps]));
```

- Run `confirm` at every opening, once what a person sees of the app has answered. A newer Version that has not said so within 60 seconds is ended, and the old app comes back. Where `confirm` says `false`, the old one is on its way, and `confirm` has run `quit`: begin nothing more.
- Run `handOver` where the person asks for the newer Version now. It runs `quit` once the newer one is to open, and the app has 30 seconds to end. Otherwise the newer one takes its place at the next start.
- Run `move` where the person asks for it, which is only useful while the state names a `move`. It runs `quit` once the copy lies there, and the copy opens by itself where the app ends within 30 seconds. Say what to do by hand where it says `failed` or `taken`.
- In an app made with Electron, provide a `FileSystem` that removes folders with `rm` of Electron's `node:original-fs`. Electron has Node take each `app.asar` for a folder, so Node's own `rm` stops at the archive in an old app: the old app stays, and no newer one is taken any more.
- Until `confirm` has said `true`, change no file of the person's in a way the old app cannot read. It may have to read them again.
- Show `changes` as quietly as those of an installation. Where the app cannot be replaced, say why and what the person can do about it.

Create two keys with it, one to use and a spare one that is kept elsewhere, and build the app with both public keys. A lost or stolen key is then changed by signing the next list with the spare one, which every app out there trusts already.

## Reference

### `@microeinhundert/updates`

This entry can be bundled for a page.

- `VersionInstall` is the port an app follows an installation through:
  - `changes` streams how far the product is from being installed, as an `InstallState`.
  - `retry` begins again after a failure.
  - `starter` gives a `VersionStarter` once a Version is installed. Its `run` takes the effect that starts a Version, told of it as a `VersionTrial`: the Version's number, the path of its program, and `begun`, `failed` and `working` to say how the start goes. `run` ends as the last start does.
  - `updates` streams how far a newer Version is, as an `UpdateState`.
- `InstallState` is the schema of the state: `Checking`, `Downloading` with the bytes received and the whole size, `Unpacking`, `Installed` with the Version's number, and `Failed` with an `InstallFailure`. It encodes without the cause of a failure.
- `UpdateState` is the schema of the state beside it:
  - `Off`: the app has no source. `Idle`: there is nothing newer. `Checking`: a look goes on.
  - `Downloading` with the bytes received and the whole size, `Unpacking` and `Ready`, each with the newer Version's number.
  - `SetAside`: `version` did not start and `inUse` takes its place. It is there until the next start, or until the app closes.
  - `WaitingForRoom`: `version` needs `missing` more bytes on the disk. The number follows the disk, and the Version arrives by itself once there is enough.
  - It has no failure: an update that fails leaves the installed Version in use, tells `onFailed` and is tried again.
- `AppUpdate` is the port an app follows its own update through:
  - `changes` streams how far a newer Version of the app is, as an `AppUpdateState`.
  - `confirm` says that this app works, and gives whether it goes on. `false` is for a newer Version that was too late, which is asked to quit. An app with nothing to confirm goes on, so run it at every opening, as often as you like.
  - `handOver` has the Version that is ready take the place of the app once it has quit, has the app quit, and gives whether it does. It looks at the app's place and at that Version once more before. `false` means that nothing changes: none is ready any more, or something is in the way, which `onFailed` hears.
  - `hasMoved` is whether `move` has opened this app, which is so for that one opening. Tell the person then that they may delete the app they had opened before.
  - `move` copies an app that cannot be replaced where it is to the folder of apps its state names, has the copy open once this app has quit, has it quit, and gives what became of that. `moved`: the copy lies there. `taken`: something lies there under the name of the app, which stays as it is, whatever it is. `failed`: the app stays where it is, since no folder takes it any more or something went wrong, which `onFailed` hears. The app that runs is never removed ([How an app moves](#how-an-app-moves)).
- `AppUpdateState` is the schema of that state: `Off`, `Idle`, `Checking`, `Downloading`, `Unpacking`, `WaitingForRoom` and `Ready` are those of an `UpdateState`, and three things differ:
  - `NotPossible`: the app cannot be replaced where it is, so nothing is asked for and nothing downloaded. Its `fault` is a `PlaceFault`: `translocated` (macOS opened the app from a random place of its own, since nobody has moved it yet), `read-only` (it is on a volume that takes no changes, such as a disk image), `unwritable` (the account may not change the app or the folder it is in) or `other-volume` (it is on another volume than `folder`). Its `move` is there where the app can move to where it could be replaced: `to` names the folder, `shared` for that of the Mac and `home` for that of the person, and `isUnderWay` says whether it moves right now, up to its end. There is none for an app that lies in one of the two already, nor where neither takes it.
  - `Ready` stays while a still newer Version is looked for and fetched.
  - `SetAside`: `inUse`, the old app, stays in its place, and `version` is never tried again. The `reason` is `failed` where `version` was there and did not confirm, and `unmoved` where the system did not let it be put there. It is said during the first opening since, and by no later one.
- `InstallFailure` is one of seven, each an error class of its own:
  - `SourceUnknown`: the app has no source.
  - `SourceUnreachable`: the source did not answer or stopped answering. What has arrived is kept.
  - `VersionListUntrusted`: the file is no signed list, none of the app's keys signed it, it is another product's, it is older than one the app has accepted, or the product's schema refuses a Version in it. One wrong Version refuses the whole list.
  - `VersionMissing`: no Version in the list fits.
  - `DiskFull`: `missing` says how many bytes have to be freed.
  - `ArchiveDamaged`: the archive is not the one the list names, or cannot be unpacked.
  - `LibraryUnusable`: the folder cannot be read or written, or an attempt crashed.
- `VersionSource` is the schema of where Versions come from: the list's address (HTTPS, or HTTP on this machine) and the public keys, one at least and none twice. A list with a valid signature by any one of them is trusted.
- `Version`, `VersionNumber`, `Platform` and `InnerPath` are the schemas a product is described with. An `InnerPath` never leaves its folder.
- `macAppProduct({ identifier, name })` describes a product that is an app of macOS, for an app called `name` whose program has the same name. Its Versions also say `cdhash`, the code hash of the app, and `minimumSystem`, the oldest macOS it runs on. Beside what every product has, it gives the `bundle` (`Shelf.app`) and the `executable` in it.

### `@microeinhundert/updates/installing`

What works on the machine. It is an entry of its own because it runs only in Node.js.

- `openVersionInstall(settings)` begins an installation. It takes an installed Version that fits, and otherwise fetches the newest one that does. A download that broke off goes on where it stopped. An installed Version is ready without the network. The installation then looks for a newer one, at once and every 4 hours, or after 15 minutes where the source could not be reached, and installs it beside the one in use.
  - It keeps which Versions have worked and which were refused in `history.json` in its folder. A folder without one, from an app that kept none, is read as Versions nothing is known of yet.
  - The newest Version starts, unless one that is as new or newer was refused: then the newest that has worked does, and where none has, the newest that was not refused. A refused Version is never started or fetched again, unless there is no other one at all.
  - Once a Version works, the older ones and the refused ones are removed. One whose start still goes on stays until a Version works the next time.
  - An archive that arrives damaged twice as an update is not fetched again until the list names another one.
  - It keeps the number of the newest list it has accepted in `accepted-list.json` in its folder, and refuses a list with a lower one from then on, so nobody can bring back a Version by sending an old list again. The installed Version stays in use.

  The settings:
  - `folder`: the folder the Versions are kept in, for this product alone.
  - `isFitting`: whether the app can use a Version on this machine. The package compares no platform itself.
  - `onFailed`: hears of each failure, with its cause and its `FetchPurpose`: `install` for a Version the person waits for, `update` for a newer one. The state waits for it, so keep it short.
  - `onRefused`: hears the number of each Version that is refused, once. Keep it short too.
  - `product`: the product.
  - `recordFile`: the name of the file in an installed Version's folder that says which Version it is, as the JSON of the product's schema. Never change it: Versions with a record of another name are not found.
  - `source`: an `Option` of the `VersionSource`.
  - `aroundFetch` (optional): wraps the fetching of a Version, for a trace of your own, and is told its `FetchPurpose` too. An update runs through it only once a newer Version is found, so an app that is open for days traces no look that found nothing.

- `FreeSpace` is the service that says how much room a disk has. `openVersionInstall` needs it, beside Effect's `FileSystem`, `Path`, `HttpClient`, `ChildProcessSpawner` and `Signature`; provide `FreeSpace.layer`.
- `failureReason(failure)` words a failure for a log, without an address or a folder of the person's.

### `@microeinhundert/updates/mac-app`

What an app of macOS needs to update itself. It runs only in Node.js, on a Mac.

- `startApp(settings)` says what an app is to do as it starts, as an `AppStart`. It never fails, since an app opens whatever is wrong with its update.
  - `Leave`: quit. A newer Version that an earlier opening left ready takes the place of the app, once it has passed every check again, or the right app is opened in the place of this copy.
  - `Open`: open, with an `AppOpening` that `openAppUpdate` needs. It says why the start could not look after the update (`failure`), whether this is a newer Version that has yet to confirm (`hasToConfirm`), and which one was set aside since the last start, and why (`setAside`, a `SetAsideVersion`).
  - Only where a newer Version is ready does it ask the source, for 3 seconds at most, and one that the Version list no longer names is removed. Without a network, or a list it can trust, the last list the app accepted holds, and the ready Version takes the app's place.
  - A change that was cut short is put right here. A Version that was set aside is noted as refused in `history.json` and removed, and is never fetched or started again. Such a start begins no change of its own, so a change that fails each time never keeps the app from opening.
  - `AppStartSettings` are the `app`, `folder`, `product` and `source` of `openAppUpdate`.

- The change itself is made by a shell script that outlives the app ([How an app changes](#how-an-app-changes)).
- `openAppUpdate(settings)` begins to look for newer Versions of the app that runs, at once and then as often as an installation does. A newer app looks once it has confirmed, and so does one whose start failed, which may have to. Each look:
  - finds out whether the app can be replaced where it is, before anything is asked for. Where it cannot, it says so and looks again the next time.
  - checks a Version that an earlier opening left ready, once per opening, and removes one that was changed since or is not newer than the app that runs.
  - reads the Version list as an installation does, with the same rules for its keys, its product and its number.
  - removes a Version that is ready where the list no longer names it, or names another archive under its number.
  - fetches the newest Version for this machine and this macOS that is newer than the app and than the one that is ready. It checks the size and the hash of the archive, and of the unpacked app the signature, the code hash the list names, the identifier, the version and the minimum system. Only an app that passes all of it is kept. Once it is ready, an older one is removed.

  The settings:
  - `app`: the app that runs, as a `RunningApp`: the path of its `bundle`, the `platform`, the number of the `system` it runs on, and its `version`. Without a `bundle` it does nothing and says `Off`.
  - `applications`: the paths of the two folders of apps the app may move to, `shared` (`/Applications`) and `home` (`~/Applications`). None for an app that does not offer to move: its state then names no `move`, and `move` says `failed`.
  - `args`: the words the app was started with, such as `process.argv`. An app that `move` has opened finds there that it has moved.
  - `folder`: the folder the newer Versions are kept in, for this app alone. It is laid out as that of an installation.
  - `opening`: what `startApp` said, once it said `Open`.
  - `quit`: quits the app, and ends as the quit has begun. `handOver` and `move` run it once another app opens as soon as this one has quit, and `confirm` where the old app is put back, also where whoever asked for that is gone meanwhile, and again each time one of them is asked for until then.
  - `aroundFetch` (optional), `onFailed`, `product` and `source`: as with `openVersionInstall`, for an update alone. The product is one of `macAppProduct`. `onFailed` also hears what kept `startApp`, `confirm`, `handOver` or `move` from its work.

- `AppSeal` is the service that checks the signature of an app of macOS (`check`) and tells its code hash (`codeHashOf`). `startApp`, `openAppUpdate` and both signing handlers need it; provide `AppSeal.layerNoDeps`, which starts the Mac's own `codesign`.
- `AppManifest` is the service that reads what an app of macOS says of itself in its `Info.plist`. `startApp`, `openAppUpdate` and `appSigningHandler` need it; provide `AppManifest.layerNoDeps`, which starts the Mac's own `plutil`.

`openAppUpdate` needs what `openVersionInstall` does beside them, and `startApp` the same without `FreeSpace`.

#### How an app changes

As the app quits, a `/bin/sh` script goes on by itself. It is told every path as a parameter, moves nothing but the two apps and removes nothing. In the `folder` of the update lie:

- `versions/<version>/`, where the newer app was fetched to;
- `aside/`, where the old one waits under its own name, so that a search of the Mac finds it;
- `hand-over/`, the record of the change: one file, which says which app changes to which Version, named after how far the change is.

| The record       | What happens                                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `awaited.json`   | The script waits for the old app to end. Where that takes over 30 seconds, nothing changes.                                                                            |
| `changing.json`  | It moves the old app aside and the newer one in, with two renames.                                                                                                     |
| `unmoved.json`   | The system refused a rename. The script takes the other one back and opens the old app, which goes on as with `refused.json`.                                          |
| `trial.json`     | It opens the newer app, which has 60 seconds to confirm. The Mac may take as long as that to start it; once it was seen to run, 5 seconds without it count as its end. |
| `confirmed.json` | The newer app works. It removes the old one, then the record.                                                                                                          |
| `returning.json` | The newer app ended or said nothing. The script ends what is left of it, moves both back and opens the old one.                                                        |
| `refused.json`   | The old app is back. Its start notes the Version as refused, removes it, then the record.                                                                              |

Renaming the file is what decides between the app and the script: only one of them can, so a newer app that confirms is never put back, and one that is put back cannot confirm. Whatever cuts a change short, the next start of either app finds the record and goes on from it.

#### How an app moves

`move` copies the app that runs into `moving/` in the `folder` of the update, checks that copy, and puts it into the folder of apps with one rename, so that no half of an app is ever there. A script then waits for the app to quit and opens the copy.

- **The folder** is `shared` where this account may put an app there, and `home` otherwise, which is made where it is missing. Either has to be on the volume of the update's `folder`, or the app could not be replaced there either.
- **The app that runs stays where it is.** A disk image takes no changes, and of an app that it opened from a random place macOS does not say where it lies. Tell the person that they may delete it: `hasMoved` of the app that opens there is true, for that one opening. The script opens the copy with the word `--moved-here` for it, and nothing is kept.
- **The copy lacks every extended attribute**, the mark of a download (`com.apple.quarantine`) among them, so macOS opens it without asking again and without a random place. It is put in place only where its signature is whole and its code hash is that of the app that runs, which the person has opened already.
- **Where something has the app's name there**, it is left alone, whether it is older, newer or running: which of the two to keep is the person's to say. `move` looks before it copies and again right before the rename.
- **Where the copy could not be opened later**, it is taken back, and `move` says `failed`. A copy that cannot be taken back stays, and the log says so (`moved_copy_left`).

### `@microeinhundert/updates/signing`

The command line of whoever publishes. It is an entry of its own so that no app carries a command line in its bundle.

- `createKeyCommand` is `create-key`: it writes a new Ed25519 private key into a file only its owner reads, prints the public key, and never writes over a file.
- `signingFlags(word, own)` gives the flags of a signing command, worded with what the product is called; the Version's number is `--<word>-version`. `own` holds a flag for each field your product adds, with the field's name as its key. The flag itself may have any name that is not taken.
- `signingHandler(product)` adds a Version to the signed list of a file and keeps every other one. It reads the size, the unpacked size and the hash off the archive, unpacks it once, and refuses one without the program that starts it. Where that program lies in an app of macOS, it refuses one whose signature does not hold once it is unpacked, and says how to pack it. Only the fields of the product's schema are published.
- `appSigningFlags(word)` and `appSigningHandler(product)` do the same for a product of `macAppProduct`. The command is told the oldest macOS with `--minimum-system`, reads the code hash off the app, and refuses an app that names another identifier, version or minimum system than is to be signed. The refusal says everything that differs.
- `removalFlags(word)` and `removalHandler(product)` make the command that takes one Version off the list, which nothing else does. They take every kind of product.
- Both signing handlers need `AppSeal`, and `appSigningHandler` needs `AppManifest` too, which are in [`@microeinhundert/updates/mac-app`](#microeinhundertupdatesmac-app), beside Effect's `FileSystem`, `Path`, `ChildProcessSpawner` and `Signature`.
- `fileSha256(file)` hashes a file piece by piece, as a list names an archive.

The commands change a list only as it was signed: by the key they sign with, or by the one that `--current-key` names, which is how a list goes over to the spare key. They sign it under its next number and say which key they used, by its public key. A file that does not exist is refused, unless `--new-list` begins the first list. A Version that is listed is never replaced, and a list that another command changes meanwhile is not written. A command that refuses says why in a sentence, writes nothing and ends with a failure.

### `@microeinhundert/updates/testing`

Helpers for the tests of an app.

- `offeringSource` starts a source on this machine with a key of its own and a spare one, and `versionOffer(product)` makes what offers a packaged build there, alone in the source's next list. Its `server` records what was asked for and can hold, break off or refuse an archive; `FIRST_PART` is how much of one arrives before that.
- `bundleFiles(program, text)` gives the files of a stand-in build, large enough to arrive in several pieces, and `packedArchive` packs them.
- `INSTALL_PLATFORM` is the platform an installation runs on. `roomOf(free)` is a disk with as much room as the test says, and `PLENTY` is enough for any build.
- `statesToEnd(install)` collects the states of an attempt; `kindsOf`, `failureOf` and `failureTag` read them. `updatesToReady(install)` collects the states of an update until it is ready, and `updatesToRest(install)` those of a look that ends without one. `nextVersion(install)` gives the Version that a start would run now, and starts nothing.
- `createSigningKey`, `listVerifier(product)` and `fileSha256` create a key, read a signed list and hash a file, for a test of the signing commands. `WHOLE_SEAL` is an `AppSeal` that finds every signature whole and gives every app the `CODE_HASH`, since a stand-in build has none; `statedManifest(facts)` is an `AppManifest` on which every app says those facts of itself.
- `macAppOffer(product)` makes what offers a stand-in for a newer build of an app of macOS, which has the `CODE_HASH` and says of itself what its list says of it. `bundledManifest` is the `AppManifest` that reads it.
- `withUnusedHandOver` runs an effect in which every change of an app that is begun comes to nothing, since a test begins it and does not quit. Its record can be read from the folder meanwhile. An app that moves is copied with `cp`, and nothing opens the copy.

## Limits

- A Version is judged by its start alone. One that works and breaks later stays in use until a newer one arrives.
- A refused Version is never tried again, even where the fault was the machine's: publish a newer one.
- Where `history.json` cannot be written, nothing is removed, and what is known of the Versions is lost with the app. Where it cannot be read, the app goes on as if nothing were known of them. The log says `version_history_not_kept` or `version_history_not_read`, with the reason.
- The HTTP client you provide must not follow redirects by itself, as `NodeHttpClient`'s do not. The installation follows them and checks each address.
- A list does not expire. Whoever can answer for the source can hold an app on the newest list it has seen, but never bring it back to an older one.
- An app that trusts a stolen key goes on trusting it until a build without that key takes its place. Whoever has the key can also sign a list with a very high number; an app that has accepted it refuses your lists until it is closed and its `accepted-list.json` deleted.
- Where `accepted-list.json` cannot be written, the number is kept only while the app is open. Where it is damaged, deleted or cannot be read, the app accepts the next list whatever its number once it is opened anew. The log says `accepted_list_not_kept` or `accepted_list_not_read`, with the reason.
- An app of macOS is signed for on a Mac alone, which has the programs that check its signature and read its `Info.plist`. That file must hold no date and no raw data, which `plutil` cannot turn into JSON.
- Whether an app can be replaced is found out by asking the system, which knows nothing of what replaces it: a check that passes is no promise that the replacing does. Where a rename fails, the old app opens again and says so once, and that Version is refused: the next newer one is tried. Where the system also refuses to put the old app back, it opens from `aside/`, and each start from there tries again to put it back.
- A newer app that crashes within a fifth of a second, before the script has seen it run, is put back only after the whole 60 seconds: until then the Mac may just be slow to start it.
- A Version that is ready is checked once per opening of the app and once more before it takes the app's place, and one that was changed since is removed and fetched again. The log says `kept_version_changed`, with the reason.
- A Version that is taken back still takes the place of an app that cannot reach its source as it starts, and of one that is told to change over (`handOver`) before its next look at the list, up to 4 hours later. One that works by then is never taken back. The log says `kept_version_taken_back` where one is removed, and `kept_version_not_checked`, with the reason, where a start could not learn whether one was taken back.
- An app cannot be changed in one step on a Mac that does not know who made it. Between the two renames nothing lies in the app's place: where the power fails in that moment, the old app waits whole in `aside/`, and opening it there puts it back.
- A newer app that a person or the Mac ends before it has confirmed is refused like one that crashed. The script cannot tell the two apart.
- Where the script itself is ended while a newer app has yet to confirm, nobody puts the old one back: the newer one is tried again at each start, and the old one waits in `aside/` until one of them works.
- Where an app takes over 30 seconds to quit after its move, nothing opens the copy, and the person has to.
- Another account's app that runs from the same place meanwhile goes on under the newer one's files.
- Signing compares the minimum system as it is written: `13` and `13.0` differ. An app that updates itself compares the numbers: they are the same.
- An archive is a `.tar.gz`, unpacked with `/usr/bin/tar` as macOS has it.

## Development

`npm run test:models` checks the model of the change of an app (`tooling/models/HandOver.tla`) in every order its script, its apps and an interruption can take. Contributor notes are in [`AGENTS.md`](AGENTS.md).
