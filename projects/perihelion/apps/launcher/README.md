# @microeinhundert/perihelion-launcher

The Launcher is the desktop app people play Perihelion with. It downloads the Stage when it is first opened, keeps it current, starts and stops it, warns of its flashing lights, and plays, pauses and seeks its Show. It is an Electron app for Macs with Apple silicon, built with Effect on React Router ([ADR 0039](../../docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)). It is private.

![The name Perihelion fills the window, its letters lit by a show. Below it stands "The Stage is ready", with a button that starts the Stage.](tests/pictures/perihelion-launcher-screens-stage-ready.png)

| Downloading the Stage                                                                                                                          | Playing the Show                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![The name fills with light from the left as the download goes on, at 34 %.](tests/pictures/perihelion-launcher-screens-stage-downloading.png) | ![The Show is playing at 1:20. The light in the name reaches as far as the line of the timeline, beside a button to pause.](tests/pictures/perihelion-launcher-screens-stage-playing.png) |

| Before a Show with flashing lights                                                                                                                                      | Asking about reports                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![A page warns of flashing lights and offers softened flashes, full flashes and closing the Stage.](tests/pictures/perihelion-launcher-screens-stage-flash-warning.png) | ![A page asks whether to report what goes wrong, lists what a report holds, and offers a yes and a no of equal rank.](tests/pictures/perihelion-launcher-screens-reports-asked-beside-a-ready-stage.png) |

## Usage

Run these in this folder, after `npm ci` at the repository's root:

```sh
npm run dev       # build the Launcher and open it
npm run build     # only build it, into dist/
npm run package   # build it, and make the app and its archive, in packaged/
```

A Launcher for other people needs the addresses of two lists and the keys that sign them. Without them it says that it has no download source, and never asks the network for one:

```sh
export PERIHELION_STAGE_VERSIONS=https://example.com/stage-versions.json
export PERIHELION_LAUNCHER_VERSIONS=https://example.com/launcher-versions.json
export PERIHELION_VERSION_KEYS=<the public key in use>,<the spare public key>
npm run package
```

[Publishing](docs/publishing.md) takes both lists from the keys to the published Version, changes a lost key for the spare one, and says where the address in Sentry is.

## Reference

### Settings

| Variable                       | What it is                                                                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PERIHELION_STAGE_VERSIONS`    | The address of the Stage's signed Version list: `https`, or `http` on this machine (`localhost`, `127.0.0.1` or `[::1]`).                                                                           |
| `PERIHELION_LAUNCHER_VERSIONS` | The address of the Launcher's own signed Version list, by the same rule.                                                                                                                            |
| `PERIHELION_VERSION_KEYS`      | The Ed25519 public keys, as `create-key` prints them, apart by commas: the one in use and the spare one. One of them has to have signed each list. They are no secret, and none stands there twice. |
| `PERIHELION_SENTRY_DSN`        | The address (DSN) of the project in Sentry the Launcher and the Stage report to. Without it, neither reports anything.                                                                              |

Set the first three or none of them: a build with only some of them fails, as one does where both lists have the same address or `PERIHELION_SENTRY_DSN` is no project in Sentry. An empty variable counts as not set. A build also fails where `PERIHELION_STAGE_RELEASES` or `PERIHELION_STAGE_KEY` is set, which the first three have replaced: unset them. A build keeps them all, and a packaged Launcher reads nothing else. One started with `npm run dev` reads them from its environment too, which then takes the place of what was built in.

### How a newer Stage arrives

The Launcher asks for the Version list as it opens and every 4 hours while it stays open. It installs a newer Stage beside the one in use, which stays as it is even while it plays, and the next start opens the newer one.

- **A Stage counts as working once its Show can be played.** The Stages before it are then removed from the disk.
- **One that ends by itself with a fault before that is set aside**, and the same start opens the newest Stage that has worked. It is never opened or downloaded again, only a newer one.
- **An update that fails shows nothing**, and the installed Stage stays in use. `launcher.log` says `stage_update_failed` with the reason, `stage_refused` with the version of a Stage that was set aside, and `stage_ended` with the exit code or the signal of one that ended.

A notice at the top right says how far an update is. Behind it are the versions of the Launcher and of the installed Stage, which "Copy" puts on the clipboard.

### How a newer Launcher arrives

The Launcher looks for a newer build of itself as often. The new build takes its place at the next start, before a window opens, or at once with "Restart to update". `launcher.log` says `launcher_update_failed` with the reason where that fails.

- **A build that was taken back** from the list is deleted, as long as it has not taken over.
- **A new build counts as working once its page has answered.** Only then is the old app deleted. One that ends before that, or says nothing for 60 seconds, is set aside, and the old app is put back and opened. What it logged is in `launcher.previous.log`, until the Launcher is opened again.
- **After a change that was cut short**, for example by a power failure, the next start puts things right. Where nothing lies in the Launcher's place then, open the old app in `launcher/aside/` ([Where it keeps its files](#where-it-keeps-its-files)): that puts it back.

A new build writes no file in a form the build before it cannot read, so that going back keeps the Stage, the answer about reports and everything else.

**"Launcher can't update"** means that the app cannot be replaced where it is. Behind the notice stands what to do: move it to the Applications folder of the home folder's disk, or open it once from the account that put it there.

**"Move to Applications"** is built and not offered yet: it waits for a trial with a copy that a browser downloaded, on another account ([the steps](../../docs/research/launcher-self-update.md#the-move-tried-by-hand)). `OFFERS_MOVE` in `src/app/lib/applications-folders.ts` is the one place that decides it.

### Reports

The Launcher and the Stage report what goes wrong to Sentry once the person has said yes, and a build without the address has nothing to ask. [What reports hold](../docs/content/docs/%28guides%29/reports.mdx) tells the person what is sent, what is taken out and what is never sent, and [ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md) says why.

- **What is no error.** What can be expected, such as no network, a full disk, a port in use or a Stage that was closed, is only in the log.
- **Finding them.** Both programs report to one project: filter by the tag `app`, `launcher` or `stage`. The environment is `production` for a packaged Launcher and `development` otherwise.
- **`reports_name_unknown`** in `launcher.log` means that the Mac did not tell the person's or the machine's name within a second, so reports may hold it.

### What the packaged app refuses

The packaged app cannot be started as plain Node (`ELECTRON_RUN_AS_NODE`) and ignores `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS` and `--inspect`. It runs only the code of its own archive, and ends as soon as it reads a part of it that was changed.

### Where it keeps its files

Everything is in `~/Library/Application Support/Perihelion`. To start afresh, quit the Launcher and delete that folder.

- `stage/versions/` holds the Stages it installed, each in a folder named after its version, and `stage/archives/` a download that has not ended.
- `stage/history.json` holds which of them have worked and which were set aside. Delete it, while the Launcher is closed, to give a Stage that was set aside another try.
- `stage/accepted-list.json` holds the number of the newest Version list it has accepted. It refuses every older one.
- `launcher/` holds the same for newer builds of the Launcher itself. During a change to one, `launcher/aside/` holds the old app and `launcher/hand-over/` how far the change is. Leave both alone: they are gone once the new build works.
- `reports.json` holds whether the person agreed to [reports](#reports), and the id of the yes.
- `launcher.log` is the log of the last run, and the first place to look when something goes wrong. Each start begins it anew and keeps the one before as `launcher.previous.log`. Nothing older is kept.

## Limits

- **It is not signed by a known developer.** macOS stops a downloaded copy until the person allows it once, in System Settings under Privacy & Security.
- **A new build that is quit before its page has answered is set aside**, since the script cannot tell that from a build that does not work. Only a still newer one replaces it.
- **The change to a new build is not proven everywhere.** Packaged Launchers have changed over on macOS 15 from a folder of their own: at the next start and by "Restart to update", and back again from a build that ended at once and from one that hung. Not tried yet:
  - a copy that was downloaded with a browser, which the person had to allow, and one in the Applications folder.
  - macOS 13, 14 and 26, and a packaged Launcher on macOS 27. On macOS 27 the steps a change-over takes were tried with a stand-in app (`docs/research/launcher-self-update.md`), and one differs: a copy of a downloaded app keeps the mark of its download (#3445).
  - a Mac that an organisation manages, and one where a second account has the same Launcher open.
  - a power failure at the very moment of the change. The states it can leave were built by hand, and a start put each right.
- **It takes a newer Stage only where that speaks this Launcher's version of the API.** Any other waits for a newer Launcher.
- **It goes back only from a Stage that doesn't start.** One that has worked once stays in use, even where it fails later: the Stages before it are gone. A newer Stage mends it, or starting afresh ([Where it keeps its files](#where-it-keeps-its-files)).
- **It plays one Stage at a time.** The Stage listens on the fixed port 30020 of this machine, so a Stage started from the project has to be closed first.
- **It plays the Show that is built into the Stage.** Tracks of your own and the editor come later.
- **A report on its way may still arrive after a no**, where the network already has it. A Stage that runs or is just starting keeps what it was started with, and reports until it is closed.
- **Sentry sees the address a report comes from**, as every server does. It is told not to keep it, but may derive a city from it, which only the project's settings in Sentry stop.
- **Its page's stacks cannot be read.** The build makes the page's scripts small and writes no source maps, so a frame there names a short name in a file of the build. Those of the main program keep the names of the functions, but give the line in the build's one file. Both need source maps, uploaded to Sentry with each release.
- **A crash of Electron's own code is not reported** where it ends the main program: nothing is left to report it.
- **It runs on Apple silicon alone.** Linux comes later.

## Development

The Launcher's parts and screens stand in the repository's [Storybook](../../../../apps/storybook/README.md); `npm run storybook` in this folder opens them alone. [Its design system](../../docs/agents/launcher-design-system.md) says how to add one.

### Try a packaged Launcher

A packaged Launcher has the identifier and the folder of the one you play with. Opened as it is, it uses your Stage, your answer about reports and your updates, and macOS may later open it in the place of yours. Give a trial its own:

1. **Change two lines, and don't commit them**: `identifier` in `src/features/launcher-update/model/launcher-product.ts` to `com.microeinhundert.perihelion.trial`, and the folder in `src/app/main.ts` to `Config.succeed('Perihelion trial')`. Two Launchers that are to follow each other need the same two lines.
2. **Run `npm run package`**, and open the app from `packaged/`.
3. **Clean up**, once the trial has quit. In this folder:

   ```sh
   LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
   "$LSREGISTER" -u "$PWD/packaged/Perihelion-darwin-arm64/Perihelion.app"
   rm -r packaged ~/"Library/Application Support/Perihelion trial"
   defaults delete com.microeinhundert.perihelion.trial
   rm ~/Library/Preferences/com.microeinhundert.perihelion.trial.plist
   ```

   `defaults` empties the trial's preferences, and leaves the empty file. Then undo the two lines.

The second command takes the app out of the list by which macOS finds apps, which deleting an app does not. **Run it for every packaged Launcher before you delete it or the worktree it is in**, a trial or not, and for each place a trial put a copy. This shows which ones are listed, also those that are gone, and `-u` takes those out as well:

```sh
"$LSREGISTER" -dump | grep 'path:.*Perihelion'
```

A trial that crashed also leaves macOS's own count of its crashes, `Perihelion_<id>.plist` in `~/Library/Application Support/CrashReporter/`. The Launcher you play with has one of the same name, so look at its date before you delete it.

### Tests

- `npm run test:coverage` also opens the built Launcher in Electron, with a stand-in for the Stage. Those tests are skipped where Electron's program is not downloaded: `npx install-electron` at the repository's root gets it.
- `npm test` opens the built page and every story in headless Chromium (`npx playwright install --only-shell chromium`, once), and compares the pictures in `tests/pictures/` and what a screen reader is given in `tests/accessibility/`.
- `npm test -- run --project stories` runs the stories alone, and with `--update` it keeps the pictures and the texts they have now. The files to run come before `--update`, which takes a word after it for its own value and then keeps nothing, without a word:

  ```sh
  npm test -- run --project stories src/shared/ui/notice.stories.tsx --update
  ```
