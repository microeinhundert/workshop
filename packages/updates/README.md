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

const VIEWER: Product<typeof ViewerVersion.Type> = {
  executableOf: ({ program }) => {
    return program;
  },
  identifier: 'com.example.viewer', // names the product in its Version list; never change it
  version: ViewerVersion,
};
```

Install it from the app. The installation runs for as long as the scope is open, so open it in a layer:

```ts
import type { VersionInstall } from '@microeinhundert/updates';
import { openVersionInstall } from '@microeinhundert/updates/installing';
import { Context, Layer } from 'effect';

class ViewerInstall extends Context.Service<ViewerInstall, VersionInstall>()('viewer/ViewerInstall') {}

const viewerInstallLayer = Layer.effect(ViewerInstall, openVersionInstall(settings));
```

Show `changes` to the person and offer `retry` after a failure. Show `updates` somewhere quiet, since nobody has to do anything about them.

Each time the person starts the product, take the `starter` and give its `run` what starts your program. The installation decides which Version it is, and you say how the start goes:

- Run `begun` once the program is about to start, and not where nothing starts, such as while another program holds its port.
- Run `working` as soon as the program does what it is for. A Version that has worked is never set aside.
- Run `failed` where the program ended by itself with a fault before that. The Version is refused, and `run` goes on with the one that worked before it.
- Say nothing where the start was ended from outside: the person cancelled it or closed the window, or your app quit. The first such end in a row counts for nothing, and the second one refuses the Version.
- End the effect only once the program has ended: the folder of a Version stays for that long.

Give whoever publishes the product a command line, with `createKeyCommand`, `signingHandler` and `removalHandler` of `@microeinhundert/updates/signing`. Create two keys with it, one to use and a spare one that is kept elsewhere, and build the app with both public keys. A lost or stolen key is then changed by signing the next list with the spare one, which every app out there trusts already.

### An app of macOS that updates itself

Describe it with `macAppProduct`, sign it with `appSigningHandler`, and ask `startApp` what to do as the app starts, once you know that no other process of it runs and before it opens a window. It says `Leave` where a newer Version takes the place of the app: quit then, and that one opens by itself. Otherwise open, and give what it said to `openAppUpdate`:

```ts
const runShelf = Effect.gen(function* () {
  const start = yield* startApp(settings);

  if (AppStart.$is('Open')(start)) {
    yield* openShelf.pipe(Effect.provide(shelfUpdateLayer(start))); // opens `openAppUpdate({ ...settings, opening: start, … })`
  }
}).pipe(Effect.provide([AppManifest.layerNoDeps, AppSeal.layerNoDeps]));
```

- Run `confirm` at every opening, once what a person sees of the app has answered. A newer Version that has not said so within 60 seconds is ended, and the old app comes back. Where `confirm` says `false`, the old one is on its way, and `confirm` has run `quit`: begin nothing more.
- Until `confirm` has said `true`, change no file of the person's in a way the old app cannot read. It may have to read them again.
- Run `handOver` where the person asks for the newer Version now. It runs `quit` once the newer one is to open, and the app has 30 seconds to end. Otherwise the newer one takes its place at the next start.
- Run `move` where the person asks for it and the state names a `move`. It runs `quit` once the copy lies there. Say what to do by hand where it says `failed` or `taken`, and tell the person that they may delete the app they had opened before once `hasMoved` is true.
- In an app made with Electron, provide a `FileSystem` that removes folders with `rm` of Electron's `node:original-fs`. Electron has Node take each `app.asar` for a folder, so Node's own `rm` stops at the archive in an old app: the old app stays, and no newer one is taken any more.

## Reference

The exports carry their own documentation. The entries differ in where they run:

- **`@microeinhundert/updates`** can be bundled for a page: the ports an app follows, their states as schemas, and what describes a product.
- **`@microeinhundert/updates/installing`** runs in Node.js: `openVersionInstall` and its services.
- **`@microeinhundert/updates/mac-app`** runs in Node.js on a Mac: `startApp`, `openAppUpdate`, `AppSeal` and `AppManifest`, which start the Mac's own `codesign` and `plutil`.
- **`@microeinhundert/updates/signing`** is the command line of whoever publishes, kept apart so that no app carries one in its bundle.
- **`@microeinhundert/updates/testing`** has a source on this machine, stand-in builds and readers of the states, for the tests of an app.

An app is replaced by a shell script that outlives it. The record of the change is one file, whose name says how far it is, and renaming it decides between the app and the script: a newer app that confirms is never put back, and one that is put back cannot confirm. Whatever cuts a change short, the next start of either app goes on from it. The stages are those of `src/features/app-update/model/hand-over-stage.ts`.

## Limits

- A Version is judged by its start alone. One that works and breaks later stays in use until a newer one arrives.
- A refused Version is never tried again, even where the fault was the machine's: publish a newer one.
- Where `history.json` cannot be written, nothing is removed, and what is known of the Versions is lost with the app. Where it cannot be read, the app goes on as if nothing were known of them.
- The HTTP client you provide must not follow redirects by itself, as `NodeHttpClient`'s do not. The installation follows them and checks each address.
- A list does not expire. Whoever can answer for the source can hold an app on the newest list it has seen, but never bring it back to an older one.
- An app that trusts a stolen key goes on trusting it until a build without that key takes its place. Whoever has the key can also sign a list with a very high number; an app that has accepted it refuses your lists until it is closed and its `accepted-list.json` deleted.
- Where `accepted-list.json` cannot be written, the number is kept only while the app is open. Where it is damaged, deleted or cannot be read, the app accepts the next list whatever its number.
- An app of macOS is signed for on a Mac alone. Its `Info.plist` must hold no date and no raw data, which `plutil` cannot turn into JSON.
- Whether an app can be replaced is found out by asking the system, which is no promise that the replacing does. Where a rename fails, the old app opens again, says so once, and that Version is refused. Where the system also refuses to put the old app back, it opens from `aside/`, and each start from there tries again.
- A newer app that crashes within a fifth of a second, before the script has seen it run, is put back only after the whole 60 seconds: until then the Mac may just be slow to start it.
- A Version that is taken back still takes the place of an app that cannot reach its source as it starts, and of one told to change over before its next look at the list, up to 4 hours later. One that works by then is never taken back.
- An app cannot be changed in one step on a Mac that does not know who made it. Where the power fails between the two renames, the old app waits whole in `aside/`, and opening it there puts it back.
- A newer app that a person or the Mac ends before it has confirmed is refused like one that crashed.
- Where the script itself is ended while a newer app has yet to confirm, nobody puts the old one back: the newer one is tried again at each start.
- Where an app takes over 30 seconds to quit after its move, nothing opens the copy, and the person has to.
- Another account's app that runs from the same place meanwhile goes on under the newer one's files.
- Signing compares the minimum system as it is written: `13` and `13.0` differ. An app that updates itself compares the numbers.
- An archive is a `.tar.gz`, unpacked with `/usr/bin/tar` as macOS has it.

## Development

`npm run test:models` checks the model of the change of an app (`tooling/models/HandOver.tla`) in every order its script, its apps and an interruption can take. Contributor notes are in [`AGENTS.md`](AGENTS.md).
