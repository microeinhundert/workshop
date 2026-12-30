# @microeinhundert/updates

This package lets an app publish new builds of a product and install them safely. It has two parts:

- **For the app:** it finds, downloads, checks and unpacks a build, and installs newer builds without a request. It can do the same for the app itself on macOS.
- **For the publisher:** it has commands that create the key and sign a build.

The package is private. It knows no product. An app describes its own.

A **Version** is one build of a product that you can download. Its name is a Semantic Version. The **Version list** is a signed text that gives the archive, the size and the hash of each Version.

## Usage

1. **Describe the product.** `Version` contains what every product has. Add only the fields of your product, and say which program starts it:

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

2. **Open the installation in the app.** It runs while the scope is open, so open it in a layer:

```ts
import type { VersionInstall } from '@microeinhundert/updates';
import { openVersionInstall } from '@microeinhundert/updates/installing';
import { Context, Layer } from 'effect';

class ViewerInstall extends Context.Service<ViewerInstall, VersionInstall>()('viewer/ViewerInstall') {}

const viewerInstallLayer = Layer.effect(ViewerInstall, openVersionInstall(settings));
```

3. **Show its state.** Show `changes` to the person, and offer `retry` after a failure. Show `updates` in a place that does not interrupt, because the person does not have to act.

4. **Start the product with the `starter`.** Do this each time the person starts the product. The installation selects the Version. Give `run` the effect that starts your program, and report how the start goes:

   - Run `begun` immediately before the program starts. Do not run it if nothing starts, for example because another program uses the port.
   - Run `working` as soon as the program does its job. The installation never sets aside a Version that has worked.
   - Run `failed` if the program ended itself with a fault before that. The installation refuses the Version, and `run` continues with the last one that worked.
   - Report nothing if the start was ended from outside: the person cancelled it or closed the window, or your app quit. The first such end in a row does not count. The second one refuses the Version.
   - End the effect only after the program has ended. The folder of a Version stays until then.

5. **Give the publisher a command line.** Make it with `createKeyCommand`, `signingHandler` and `removalHandler` of `@microeinhundert/updates/signing`.

6. **Create two keys** with that command line: one to use, and a spare one that you keep in another place. Build the app with both public keys. If the first key is lost or stolen, sign the next list with the spare one. Every installed app already trusts it.

### An app of macOS that updates itself

Describe the app with `macAppProduct` and sign it with `appSigningHandler`. When the app starts, call `startApp` before you open a window, and after you know that no other process of the app runs:

- If it answers `Leave`, quit. A newer Version takes the place of the app and opens itself.
- If it answers `Open`, open the app and give the answer to `openAppUpdate`:

```ts
const runShelf = Effect.gen(function* () {
  const start = yield* startApp(settings);

  if (AppStart.$is('Open')(start)) {
    yield* openShelf.pipe(Effect.provide(shelfUpdateLayer(start))); // opens `openAppUpdate({ ...settings, opening: start, … })`
  }
}).pipe(Effect.provide([AppManifest.layerNoDeps, AppSeal.layerNoDeps]));
```

Then use the functions of `openAppUpdate`:

- **`confirm`**: run it at every start, after the visible part of the app has answered. If a newer Version does not confirm in 60 seconds, it is ended and the old app comes back.
  - If `confirm` answers `false`, the old app is about to return and `confirm` has run `quit`. Start nothing more.
  - Before `confirm` answers `true`, do not change a file of the person in a way that the old app cannot read.
- **`handOver`**: run it if the person asks for the newer Version now. It runs `quit` when the newer Version is ready to open. The app then has 30 seconds to end. If it takes longer, the newer Version takes its place at the next start.
- **`move`**: run it if the state names a `move` and the person asks for it. It runs `quit` when the copy is in its new place. If it answers `failed` or `taken`, tell the person what to do by hand. When `hasMoved` is true, tell the person that they can delete the old app.

**In an Electron app**, provide a `FileSystem` that removes folders with `rm` of `node:original-fs`. Electron makes Node.js treat each `app.asar` as a folder, so the normal `rm` stops at the archive in an old app. The old app then stays, and the app takes no newer Version.

## Reference

The exports have their own documentation. Each entry is for one environment:

- **`@microeinhundert/updates`** can be bundled for a page. It has the ports that an app follows, their states as schemas, and the types that describe a product.
- **`@microeinhundert/updates/installing`** runs in Node.js. It has `openVersionInstall` and its services.
- **`@microeinhundert/updates/mac-app`** runs in Node.js on a Mac. It has `startApp`, `openAppUpdate`, `AppSeal` and `AppManifest`, which use `codesign` and `plutil` of the Mac.
- **`@microeinhundert/updates/signing`** is the command line of the publisher. It is separate, so no app bundles it.
- **`@microeinhundert/updates/testing`** is for the tests of an app. It has a source on this machine, example builds and readers of the states.

A shell script replaces the app, and the script continues after the app ends. One file records the change, and its name gives the stage (`src/features/app-update/model/hand-over-stage.ts`). A rename of that file decides between the app and the script. Thus a newer app that confirms is never replaced, and an app that is replaced cannot confirm. If something interrupts a change, the next start of either app continues it.

## Limits

**Versions**

- The package judges a Version only by its start. If a Version works and fails later, it stays in use until a newer one arrives.
- A refused Version is never tried again, also if the machine caused the fault. Publish a newer one.
- If `history.json` cannot be written, nothing is removed, and the record of the Versions is lost when the app closes. If it cannot be read, the app continues as if there were no record.
- An archive is a `.tar.gz`. `/usr/bin/tar` of the system unpacks it, on macOS and on Linux.

**The Version list and its keys**

- The HTTP client that you provide must not follow redirects itself. The clients of `NodeHttpClient` do not. The installation follows the redirects and checks each address.
- A list does not expire. A person who controls the source can keep an app on the newest list that it has seen. They cannot move it to an older list.
- An app that trusts a stolen key trusts it until you replace the app with a build without that key.
- A person with the key can sign a list with a very high number. An app that accepted it refuses your lists. To repair this, close the app and delete its `accepted-list.json`.
- If `accepted-list.json` cannot be written, the app keeps the number only while it is open. If the file is damaged, deleted or cannot be read, the app accepts the next list with any number.

**An app of macOS that updates itself**

- You can sign the app only on a Mac. Its `Info.plist` must contain no date and no raw data, because `plutil` cannot turn them into JSON.
- Signing compares the minimum system as text, so `13` and `13.0` differ. An app that updates itself compares the numbers.
- The package asks the system if the app can be replaced. The replacement can still fail:
  - If a rename fails, the old app opens again and says so once. That Version is refused.
  - If the system also does not let the old app return, it opens from `aside/`. Each start from there tries again.
- If a newer app crashes in the first 0.2 seconds, the script has not yet seen it run. The old app then returns only after 60 seconds, because the Mac can be slow to start an app.
- If a person or the Mac ends a newer app before it confirms, it is refused as if it had crashed.
- If the script itself is ended before a newer app confirms, the old app does not return. Each start tries the newer app again.
- A Version that you took back can still replace an app in two cases. The app cannot reach its source when it starts. Or the app is told to change before it reads the list again, at most 4 hours later. If that Version works, it stays.
- On a Mac that does not know the developer of the app, the replacement needs two renames. If the power fails between them, the old app is complete in `aside/`. Open it there to put it back.
- If an app needs more than 30 seconds to quit after its move, nothing opens the copy. The person must open it.
- If another account has the app open from the same place, that app continues with the files of the newer one.

## Development

`npm run test:model-checks` checks the model of the replacement of an app (`tooling/models/HandOver.tla`). It covers every order of the script, the apps and an interruption. Contributors read [`AGENTS.md`](AGENTS.md).
