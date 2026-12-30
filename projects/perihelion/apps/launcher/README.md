# @microeinhundert/perihelion-launcher

This app is the Launcher, the desktop app that people use to play Perihelion. It downloads the Stage when it is first opened, keeps it up to date, and starts and stops it. It warns of flashing lights, opens the Show with the name of the artist, and plays, pauses and seeks the Show. It is an Electron app for Macs with Apple silicon and, from the repository, for Linux, built with Effect on React Router ([ADR 0039](../../docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)). The app is private.

![The name Perihelion fills the window, its letters lit by a show. Below it stands "The Stage is ready", with a button that starts the Stage.](tests/pictures/perihelion-launcher-screens-stage-ready.png)

| Downloading the Stage                                                                                                                          | Playing the Show                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![The name fills with light from the left as the download goes on, at 34 %.](tests/pictures/perihelion-launcher-screens-stage-downloading.png) | ![The Show is playing at 1:20. The light in the name reaches as far as the line of the timeline, beside a button to pause.](tests/pictures/perihelion-launcher-screens-stage-playing.png) |

| Before a Show with flashing lights                                                                                                                                      | Asking about reports                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![A page warns of flashing lights and offers softened flashes, full flashes and closing the Stage.](tests/pictures/perihelion-launcher-screens-stage-flash-warning.png) | ![A page asks whether to report what goes wrong, lists what a report holds, and offers a yes and a no of equal rank.](tests/pictures/perihelion-launcher-screens-reports-asked-beside-a-ready-stage.png) |

| Before the Show                                                                                                                                                                                                                           | During its Opening                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![A page asks "Who is on stage?", with a field for the artist, one for how the name is said, and a switch for the Opening above the button that starts the Show.](tests/pictures/perihelion-launcher-screens-opening-before-the-show.png) | ![The Opening is playing with 11 seconds left. The name is filled with light as far as the Opening is, beside a button to pause and one to skip.](tests/pictures/perihelion-launcher-screens-opening-playing.png) |

## Usage

Run `npm ci` at the repository root. Then run these commands in this folder:

```sh
npm run dev       # build the Launcher and open it
npm run build     # only build it, into dist/
npm run package   # build it, and make the app and its archive, in packaged/ (on a Mac)
```

On Linux, [Electron can need one step first](docs/on-linux.md).

### A Launcher for other people

A Launcher for other people needs the addresses of two lists and the keys that sign them. Without them, it says that it has no download source and never uses the network to find one:

```sh
export PERIHELION_STAGE_VERSIONS=https://example.com/stage-versions.json
export PERIHELION_LAUNCHER_VERSIONS=https://example.com/launcher-versions.json
export PERIHELION_VERSION_KEYS=<the public key in use>,<the spare public key>
npm run package
```

The first `dev` or `package` downloads the [voice](docs/opening.md), 65 MB, into `voice/`. It needs the network for that one time. `npx --no-install launcher fetch-voice` does only the download.

[Publishing](docs/publishing.md) explains both lists, from the keys to the published Version. It also says how to replace a lost key and where to find the address in Sentry.

## Reference

### Settings

| Variable                       | Meaning                                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PERIHELION_STAGE_VERSIONS`    | The address of the Stage's signed Version list. Use `https`, or `http` on this machine (`localhost`, `127.0.0.1` or `[::1]`).                                                                    |
| `PERIHELION_LAUNCHER_VERSIONS` | The address of the Launcher's own signed Version list, with the same rule.                                                                                                                       |
| `PERIHELION_VERSION_KEYS`      | The Ed25519 public keys that `create-key` prints, separated by commas: the key in use and the spare key. One of them must have signed each list. They are not secret. Do not name one two times. |
| `PERIHELION_SENTRY_DSN`        | The address (DSN) of the Sentry project for the reports of the Launcher and the Stage. Without it, neither reports anything.                                                                     |

A build fails if:

- only some of the first three variables are set. Set all of them or none;
- both lists have the same address;
- `PERIHELION_SENTRY_DSN` is not a project in Sentry;
- `PERIHELION_STAGE_RELEASES` or `PERIHELION_STAGE_KEY` is set. The first three variables replace them, so unset them.

An empty variable counts as not set. A build stores the variables, and a packaged Launcher reads nothing else. A Launcher that you start with `npm run dev` also reads its environment, which overrides the stored values.

### How a newer Stage arrives

The Launcher reads the Version list when it opens, and then every 4 hours. It installs a newer Stage beside the one in use, also while that one plays. The next start opens the newer one.

- **A Stage works when its Show can be played.** The Launcher then removes the older Stages from the disk.
- **A Stage that ends itself with a fault before that is set aside.** The same start then opens the newest Stage that has worked. The Launcher never opens or downloads the failed Stage again.
- **A failed update shows nothing.** The installed Stage stays in use. `launcher.log` contains `stage_update_failed` with the reason, `stage_refused` with the version of a Stage that was set aside, and `stage_ended` with the exit code or the signal.

A notice at the top right shows the progress of an update. Open it to see the versions of the Launcher and of the installed Stage. "Copy" puts them on the clipboard.

### How a newer Launcher arrives

The Launcher looks for a newer build of itself at the same times. The new build takes its place at the next start, before a window opens. With "Restart to update" it does so immediately. If the update fails, `launcher.log` contains `launcher_update_failed` with the reason.

- **A build that was taken back** from the list is deleted, if it has not yet replaced the app.
- **A new build works when its page has answered.** Only then is the old app deleted. If the new build ends before that, or does not answer for 60 seconds, it is set aside. The old app returns and opens. The log of the new build is in `launcher.previous.log` until you open the Launcher again.
- **If something interrupts the change**, such as a power failure, the next start repairs it. If there is then no app in the Launcher's place, open the old app in `launcher/aside/` ([Where it keeps its files](#where-it-keeps-its-files)). That puts it back.

A new build writes no file in a form that the earlier build cannot read. Thus a return to the earlier build keeps the Stage, the answer about reports and everything else.

**"Launcher can't update"** means that the app cannot be replaced in its folder. The notice says what to do. Either move the app to the Applications folder on the disk of the home folder, or open it once from the account that put it there.

**"Move to Applications"** is built, but the Launcher does not offer it. It first needs a test with a copy that a browser downloaded, on another account ([the steps](../../docs/research/launcher-self-update.md#the-move-tried-by-hand)). `OFFERS_MOVE` in `src/app/lib/applications-folders.ts` turns it on.

### The Opening

A Show that starts from its beginning opens with the [Opening](../docs/content/docs/%28guides%29/lights/opening.mdx). In its 26 seconds, the LED wall shows the name of the artist and a voice announces it. [The Opening and the voice](docs/opening.md) explains the page "Who is on stage?", the voice, how the Stage gets the sound, and the licenses.

### Reports

After the person agrees, the Launcher and the Stage report faults to Sentry. A build without the address does not ask. [What reports hold](../docs/content/docs/%28guides%29/reports.mdx) tells the person what is sent, what is removed and what is never sent. [ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md) gives the reasons.

- **What is not a fault.** Expected problems are only in the log: no network, a full disk, a port in use, or a Stage that was closed.
- **How to find reports.** Both programs report to one project. Filter by the tag `app`, with the value `launcher` or `stage`. The environment is `production` for a packaged Launcher and `development` for others.
- **`reports_name_unknown`** in `launcher.log` means that the computer did not give the name of the person or the machine within one second. Reports can then contain that name.

### What the packaged app refuses

- It does not start as plain Node.js (`ELECTRON_RUN_AS_NODE`).
- It ignores `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS` and `--inspect`.
- It runs only the code of its own archive. If a part of the archive was changed, it ends when it reads that part.

### Where it keeps its files

All files are in `~/Library/Application Support/Perihelion` on a Mac and in `~/.config/Perihelion` on Linux. To start again from nothing, quit the Launcher and delete that folder.

- **`stage/versions/`** contains the installed Stages, each in a folder with the name of its version. `stage/archives/` contains a download that is not complete.
- **`stage/history.json`** records which Stages worked and which were set aside. To try a Stage again that was set aside, quit the Launcher and delete this file.
- **`stage/accepted-list.json`** contains the number of the newest Version list that the Launcher accepted. It refuses every older list.
- **`launcher/`** contains the same for newer builds of the Launcher. During a change, `launcher/aside/` contains the old app and `launcher/hand-over/` the state of the change. Do not touch them. They are deleted when the new build works.
- **`announcements/`** contains what the [voice](docs/opening.md) has said, so it speaks a name only one time. It holds at most 32 MB, about 150 names. The Launcher deletes the ones that were not used for the longest time, and makes them again if necessary.
- **`opening.json`** records whether the Opening plays before a Show. If the file is missing or cannot be read, the Opening plays.
- **`reports.json`** records whether the person agreed to [reports](#reports), and the id of the agreement. If the file is missing or cannot be read, the Launcher asks.
- **`launcher.log`** is the log of the last run. If something goes wrong, look here first. Each start begins a new log and keeps the last one as `launcher.previous.log`. Older logs are deleted. A line `kept_file_unreadable` names the file that could not be read, `opening.json` or `reports.json`, and the reason.

## Limits

- **The app is not signed by a known developer.** macOS stops a downloaded copy until the person allows it once, in System Settings under Privacy & Security.
- **A new build that you quit before its page has answered is set aside.** The script cannot tell this from a build that does not work. Only a newer build replaces it.
- **The change to a new build is not tested everywhere.** Packaged Launchers changed on macOS 15 from their own folder: at the next start, and with "Restart to update". They also returned from a build that ended immediately and from one that hung. These cases are not tested:
  - a copy that a browser downloaded and that the person had to allow, and a copy in the Applications folder;
  - macOS 13, 14 and 26, and a packaged Launcher on macOS 27. On macOS 27, the steps were tested with an example app ([the results](../../docs/research/launcher-self-update.md)). One step differs: a copy of a downloaded app keeps the mark of its download;
  - a Mac that an organisation manages, and a Mac where a second account has the same Launcher open;
  - a power failure at the moment of the change. The possible states were made by hand, and a start repaired each one.
- **It installs a newer Stage only if that Stage uses this Launcher's version of the API.** Other Stages wait for a newer Launcher.
- **It returns only from a Stage that does not start.** A Stage that worked once stays in use, also if it fails later, because the older Stages are gone. To repair this, wait for a newer Stage or start again from nothing ([Where it keeps its files](#where-it-keeps-its-files)).
- **It plays one Stage at a time.** The Stage uses the fixed port 30020 of this machine. Close a Stage that you started from the project first.
- **It plays only the Show that is built into the Stage.** You cannot use your own tracks, and there is no editor.
- **A report can still arrive after a no**, if the network already has it. A Stage that runs or starts at that moment keeps its settings, and reports until it is closed.
- **Sentry sees the address that a report comes from**, as every server does. The Launcher tells Sentry not to keep it. Sentry can still derive a city from it. Only the settings of the project in Sentry prevent that.
- **You cannot read the stacks of its page.** The build makes the scripts of the page small and writes no source maps, so a frame shows a short name in a file of the build. Frames of the main program keep the names of the functions, but give the line in a file of the build. Both need source maps that are uploaded to Sentry with each release.
- **A crash in the code of Electron is not reported** if it ends the main program.
- **The app that people download runs only on Apple silicon.** `npm run package`, the signing of its Versions and its own updates need a Mac.

## Development

The parts and screens of the Launcher are in the repository's [Storybook](../../../../apps/storybook/README.md). `npm run storybook` in this folder opens only them. [Its design system](../../docs/agents/launcher-design-system.md) says how to add one. Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.

### Try a packaged Launcher

A packaged Launcher has the same identifier and folder as the Launcher that you play with. **If you open it without a change, it uses your Stage, your answer about reports and your updates.** Later, macOS can open it in place of yours. Give a trial its own identifier and folder:

1. **Change two lines, and do not commit them.** In `../../packages/launcher-cli/src/shared/model/launcher-product.ts`, set `identifier` to `com.microeinhundert.perihelion.trial`. In `src/app/main.ts`, set the folder to `Config.succeed('Perihelion trial')`. If one trial must update to another, both need the same two lines.
2. **Run `npm run package`**, and open the app from `packaged/`.
3. **Quit the trial, then clean up.** Run in this folder:

   ```sh
   LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
   "$LSREGISTER" -u "$PWD/packaged/Perihelion-darwin-arm64/Perihelion.app"
   rm -r packaged ~/"Library/Application Support/Perihelion trial"
   defaults delete com.microeinhundert.perihelion.trial
   rm ~/Library/Preferences/com.microeinhundert.perihelion.trial.plist
   ```

   `defaults` empties the preferences of the trial and leaves the empty file, which the last command deletes. Then undo the two lines.

The second command removes the app from the list that macOS uses to find apps. When you delete an app, it stays in that list. **Run the command for every packaged Launcher before you delete it or its worktree**, and for each place where a trial put a copy. To see which ones are listed, use this command. It also shows deleted ones, and `-u` removes those too:

```sh
"$LSREGISTER" -dump | grep 'path:.*Perihelion'
```

If a trial crashed, macOS also keeps a count of its crashes, `Perihelion_<id>.plist` in `~/Library/Application Support/CrashReporter/`. The Launcher that you play with has a file of the same kind. Look at the date before you delete one.

### Tests

- `npm test` opens the built page and every story in headless Chromium. It compares the pictures in `tests/pictures/` and the texts for a screen reader in `tests/accessibility/`. Install Chromium once: `npx playwright install --only-shell chromium`.
- `npm run test:coverage` also opens the built Launcher in Electron, with an example Stage. If the program of Electron is not downloaded, these tests are skipped. To download it, run `npx install-electron` at the repository root.
- `npm test -- run --project stories` runs only the stories. With `--update`, it keeps the new pictures and texts.

**Write the files to run before `--update`.** Otherwise `--update` reads the file name as its own value, keeps nothing and gives no message:

```sh
npm test -- run --project stories src/shared/ui/notice.stories.tsx --update
```
