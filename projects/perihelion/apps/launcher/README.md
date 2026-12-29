# @microeinhundert/perihelion-launcher

The Launcher is the desktop app people play Perihelion with. It downloads the Stage when it is first opened, keeps it current, starts and stops it, warns of its flashing lights, opens its Show with an artist's name, and plays, pauses and seeks it. It is an Electron app for Macs with Apple silicon, built with Effect on React Router ([ADR 0039](../../docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)). It is private.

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

Run these in this folder, after `npm ci` at the repository's root:

```sh
npm run dev       # build the Launcher and open it
npm run build     # only build it, into dist/
npm run package   # build it, and make the app and its archive, in packaged/
```

`dev` and `package` also fetch the [voice](#the-voice) the first time, 65 MB into `voice/`, and need the network for it once. `node src/app/cli.ts fetch-voice` does only that.

A Launcher for other people needs the addresses of two lists and the keys that sign them. Without them it says that it has no download source, and never asks the network for one:

```sh
export PERIHELION_STAGE_VERSIONS=https://example.com/stage-versions.json
export PERIHELION_LAUNCHER_VERSIONS=https://example.com/launcher-versions.json
export PERIHELION_VERSION_KEYS=<the public key in use>,<the spare public key>
npm run package
```

### Publish a Version of the Stage

A Launcher finds the Versions of the Stage in a signed Version list, and downloads the newest that fits it. One that has a Stage already gets the newer one within hours, without asking ([How a newer Stage arrives](#how-a-newer-stage-arrives)).

1. **Create two keys**, once: the one in use and a spare one. The command writes the private key into a new file that only you can read, never over one that is there, and prints the public key, which is also the name of the key:

   ```sh
   node src/app/cli.ts create-key --private-key ~/perihelion-version.key
   ```

   For the spare key, run it a second time on another machine, or into a file on a drive you then unplug. The file of the spare private key stays off the machine you sign on until you need it. `PERIHELION_VERSION_KEYS` holds both public keys, apart by a comma.

   Keep both private keys out of the repository, and a copy of each in a safe place. A Launcher trusts only the keys it was built with, and one of them has to sign the list: a lost or stolen key is changed for the spare one ([Change to the spare key](#change-to-the-spare-key)), but once both are lost, everyone needs a new Launcher.

2. **Pack the Stage.** This starts from `Perihelion.app`, the Stage as an app that opens without Unreal Engine. The repository has no command that makes one yet: those of the [Stage's workspace](../stage/README.md) all run it from the project, with the engine. Where you make one with Unreal's own packaging, never pass `-CrashReporter`: it would put the engine's crash window into the app, which sends its reports to Epic ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)).

   Check the app's signature, and pack it from the folder it lies in, under a name with its version:

   ```sh
   codesign --verify --deep --strict Perihelion.app
   tar --no-xattrs --no-mac-metadata -czf stage-1.4.0.tar.gz Perihelion.app
   ```

   The first command prints nothing where the signature holds. Where it does not, `codesign --force --deep --sign - Perihelion.app` signs the app without an Apple Developer account. Leave out neither of the two long flags of `tar`: a Mac keeps attributes beside some files, and packed with the app they break its signature. Step 4 refuses such an archive.

3. **Attach the archive to a GitHub Release** of this repository, and publish the release: the files of a draft are not public. GitHub takes files of less than 2 GiB.

4. **Add it to the signed Version list**, with the address of the attached file, as the GitHub Release's page links it. `--list` is the file of the list as it is published now, which the command changes; add `--new-list` for the first Version there is, when there is no such file yet:

   ```sh
   node src/app/cli.ts sign-stage-version \
     --private-key ~/perihelion-version.key \
     --archive stage-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/stage-1.4.0.tar.gz" \
     --executable Perihelion.app/Contents/MacOS/Perihelion \
     --stage-version 1.4.0 \
     --api-version <the version of its API> \
     --platform darwin-arm64 \
     --list stage-versions.json
   ```

   `--api-version` is the version of the Remote Control API that Stage speaks, which `npm run unreal:remote -- get-api` prints in the [Stage's workspace](../stage/README.md) while it runs. `--executable` is the path of the app's program inside the archive.

   The command reads the archive on your disk and asks nothing of the address. It unpacks the archive once and refuses one that the Launcher cannot unpack, or whose app has a broken signature, so it runs on a Mac. Every other Version stays in the list: a Launcher downloads only a Stage that speaks its own version of the API, so an older Launcher still needs the older Stage.

   Sign the very file you attached. A Launcher throws away an archive with other bytes, and the same Stage packed again has others.

5. **Commit the Version list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub: a Launcher that reads the list earlier cannot install the Stage. The value of `PERIHELION_STAGE_VERSIONS` is the list's address there, `https://raw.githubusercontent.com/<owner>/<repository>/main/<path of the list>`.

Both files can also lie in one folder of any server: leave `--archive-address` out, and upload the archive first and the list after it. The server should answer range requests, so that a broken download goes on where it stopped.

**Never go back to an older list**, such as by reverting the commit. The list has a number that grows by one each time it is signed, and a Launcher refuses every list with a lower number than the highest it has accepted, so that nobody can send it an old one. Change the newest list instead.

To take a Version back, such as one that turns out broken, remove it from the list and publish the list again. Nothing else removes one, and a Launcher that has installed it keeps it:

```sh
node src/app/cli.ts remove-stage-version \
  --private-key ~/perihelion-version.key \
  --stage-version 1.4.0 \
  --platform darwin-arm64 \
  --list stage-versions.json
```

### Publish a Version of the Launcher

The Launcher has a signed Version list of its own, `launcher-versions.json`, which the same two keys sign. [Create the keys](#publish-a-version-of-the-stage) first if there are none yet. A Launcher finds newer ones there, downloads them and changes over to them by itself ([How a newer Launcher arrives](#how-a-newer-launcher-arrives)).

1. **Raise the version** in this folder's `package.json`, and run `npm install --package-lock-only --ignore-scripts` at the repository's root. The app takes its version from there, and shows it at the top right. A list takes each version once.

2. **Package it**, on a Mac, with the three variables of [Usage](#usage) set:

   ```sh
   npm run package
   ```

   It ends with what it made:

   ```text
   app             …/packaged/Perihelion-darwin-arm64/Perihelion.app
   archive         …/packaged/perihelion-launcher-1.4.0.tar.gz
   version         1.4.0
   minimum system  13.0
   size            121893232 bytes
   SHA-256         d3bed443831d661fd690cfc33de1e3e063eae5ef1341517881c6d8deb1908272
   code hash       237ee6ad150ccbc2f2cff287a8031ce751d356e5
   ```

   `minimum system` is the oldest macOS it runs on. The code hash is what the Mac knows this build by: the same build has the same one on every Mac, and any other build another.

3. **Open the app once** and see that it installs a Stage. What is signed can be taken back, but not from those who have it.

4. **Attach the archive to a GitHub Release** of this repository, and publish the release.

5. **Add it to the signed Version list**, with the address of the attached file, as the GitHub Release's page links it. Add `--new-list` for the first Version there is, when there is no such file yet:

   ```sh
   node src/app/cli.ts sign-launcher-version \
     --private-key ~/perihelion-version.key \
     --archive packaged/perihelion-launcher-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/perihelion-launcher-1.4.0.tar.gz" \
     --launcher-version 1.4.0 \
     --minimum-system 13.0 \
     --platform darwin-arm64 \
     --list launcher-versions.json
   ```

   The command unpacks the archive once. It refuses an app whose signature is broken, and one whose identifier, version or minimum system is another than what is being signed, and says which. It reads the size, the SHA-256 and the code hash off the archive itself.

6. **Commit the Version list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub. The value of `PERIHELION_LAUNCHER_VERSIONS` is the list's address there.

Never go back to an older list here either. To take a Version back, remove it and publish the list again. A Launcher that has only downloaded it deletes it ([How a newer Launcher arrives](#how-a-newer-launcher-arrives)); one that already runs it keeps it until a newer one arrives:

```sh
node src/app/cli.ts remove-launcher-version \
  --private-key ~/perihelion-version.key \
  --launcher-version 1.4.0 \
  --platform darwin-arm64 \
  --list launcher-versions.json
```

The Stage's commands refuse the Launcher's list, and the Launcher's commands the Stage's.

### Change to the spare key

Do this where the key in use is lost, or where somebody else may have it. Every Launcher trusts the spare key already, so all of them go on getting newer Versions. Do each step for both lists.

1. **Sign the list with the spare key** from now on. Name the public key of the old one, once, with the next Version you add or remove, since the list still has its signature:

   ```sh
   node src/app/cli.ts sign-stage-version \
     --private-key <the file of the spare private key> \
     --current-key <the public key of the old key> \
     …
   ```

   Publish the list.

2. **Create a new spare key**, as in step 1 above, and build the next Launcher with the two public keys that are good now: `PERIHELION_VERSION_KEYS=<the spare that is now in use>,<the new spare>`.

A Launcher that was built with the old key goes on trusting it. So a stolen key can still sign for every Launcher that has not been replaced by that build.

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

An installed Stage is ready without the network. The Launcher then asks for the Version list, as it opens and every 4 hours while it stays open, or after 15 minutes where the source could not be reached. It downloads a newer Stage that fits it, checks it and unpacks it beside the installed one, which stays as it is even while it plays. The next start opens the newer one. Until then it stays ready, also where Start is pressed while an older Stage runs.

**A Stage counts as working once its Show can be played.** The Stages before it are then removed from the disk, but for one that still runs.

**One that ends by itself with a fault before that is set aside.** The same start then opens the newest Stage that has worked, or the newest other one where none has. A Stage that was closed while it loaded, or that the Launcher left behind as it quit, gets a second try, and is set aside where that happens twice in a row. A Stage that was set aside is never opened or downloaded again, only a newer one. The only Stage on the Mac is opened all the same, since there is no other.

**Where the disk has too little room, the update waits.** It looks again every 10 seconds and goes on by itself. Nothing is deleted for it.

A notice at the top right says how far that is on every screen: "Stage 1.4.0", "New Stage 42%", "New Stage unpacking", "New Stage ready", "New Stage needs 1.9 GB more" or "New Stage set aside". The pointer, the keyboard or a tap on it shows the rest, such as which Stage is in use instead. "Set aside" stands there until the next start. Before there is a Stage it says "Launcher 1.4.0".

Behind the notice are also the versions of the Launcher and of the installed Stage, on every screen, and "Copy" puts both on the clipboard, for whoever asks which ones they are.

A build without the addresses of the Version lists ([Settings](#settings)) never asks the network for a Stage or a Launcher, and its notice says that it updates neither the installed Stage nor itself.

An update that fails shows nothing, and the installed Stage stays in use. `launcher.log` then says `stage_update_failed` with the reason, and the Launcher tries again later. A download that broke off goes on where it stopped. An archive that was damaged twice is not downloaded again until the list names another one in its place.

`launcher.log` also says `stage_refused` with the version where a Stage was set aside, and `stage_ended` with the exit code or the signal of a Stage that ended.

### How a newer Launcher arrives

The Launcher looks for a newer build of itself as often as for a newer Stage, and also while a Stage installs or plays. It takes only one that the Mac's version of macOS can run. It unpacks the new build in its own folder, and keeps it only where the app's signature is whole and its code hash, identifier, version and minimum system are the ones the Version list names. A build that is ready is checked again at the next opening. A failure shows nothing here either; `launcher.log` says `launcher_update_failed` with the reason.

The notice tells of it too: "New Launcher 43%", "New Launcher unpacking", "New Launcher ready", "New Launcher needs 180.0 MB more" or "New Launcher set aside". Where the Stage has news at the same time, the notice shows the more pressing of the two, and both stand behind it. A download that goes on is more pressing than a Launcher that can move.

**The new build takes the Launcher's place at the next start**, before a window opens. The Launcher that starts checks it once more, starts a small script that goes on by itself, and quits. The script waits for that, moves the old app aside, moves the new one in its place under the same name, and opens it.

**One that was taken back never does, as far as the Launcher can know.** Where a new build is ready, the Launcher that starts asks for the Version list first, for 3 seconds at most, and deletes a build the list no longer names. Each look while it is open does the same. Without a network the list it saw last counts, so the build takes over and no start is held up. `launcher.log` says `kept_version_taken_back` with the version.

**"Restart to update"** stands behind "New Launcher ready" and does the same at once. It quits the Launcher as its menu does, which closes a running Stage first, and the notice says so while one is open. Where the new build cannot take over, the Launcher stays open and says so where the button is: in the notice, or on the page beside its buttons.

**A new build counts as working once its page has answered**, which is when the page asks the Launcher for what it is to show. Only then is the old app deleted. Until then the new build looks for no update of its own.

**One that ends before that, or says nothing for 60 seconds, is set aside.** The script ends what is left of it, puts the old app back and opens it. That one says once that the new build was set aside, and deletes it. It is never downloaded or opened again, only a newer one. What the build that failed logged is in `launcher.previous.log`, until the Launcher is opened again.

**One that macOS doesn't let into the Launcher's place is set aside too.** The old app stays or goes back, opens, and says once that the new build couldn't be put in place. The next newer one is tried.

**A change that was cut short is put right at the next start**, for example after a power failure. Where nothing lies in the Launcher's place then, the old app is in `launcher/aside/`, and a search of the Mac finds it: opening it there puts it back.

Your Stage, your answer about reports and everything else in the folder stay as they are, after an update and after going back. A new build writes no file in a form the build before it cannot read.

**"Launcher can't update"** means that the app cannot be replaced where it is. The Launcher finds that out before it downloads anything, and looks again as often as for a newer build. Behind the notice stands what to do:

| Why                                                                                              | What to do                                                |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| macOS runs it from a temporary place, as it does with a downloaded app that nobody has moved yet | Move it to the Applications folder, and open it there     |
| It is on a disk that can't be written to, such as a disk image                                   | Move it to the Applications folder, and open it there     |
| The account may not change the app or the folder it is in                                        | Open it once from the account that put it there           |
| It is on another disk than the home folder                                                       | Move it to the disk of the home folder, and open it there |

One started with `npm run dev` lies in no app and does not update itself.

**"Move to Applications"** is built and not offered yet: it waits for a trial with a copy that a browser downloaded, on another account ([the steps](../../docs/research/launcher-self-update.md#the-move-tried-by-hand)). `OFFERS_MOVE` in `src/app/lib/applications-folders.ts` is the one place that decides it. Once it is `true`:

- **The button takes the place of the second line** of the table, wherever the Launcher lies in neither Applications folder and one of them takes it: that of the Mac first, and `~/Applications` for an account that may not change that one.
- **The Launcher copies itself there**, checks that the copy is whole and the same build, quits as its menu does, which closes a running Stage, and opens there. macOS does not ask again whether to open it, since the copy is what the person has already allowed.
- **The copy it was opened from stays**, since macOS does not say where that one lies. The moved Launcher says so when it opens: "Launcher moved" in the notice, and behind it that the one opened before can be deleted. That stands there until the next start, and gives way only where a newer Launcher is ready and a newer Stage is there or on its way.
- **Another Perihelion that lies there is never touched**, whether it is older, newer or open. The Launcher says so, with what to do, and stays open.
- **Where the move fails**, the Launcher stays open too, and says what to do by hand. `launcher.log` says `launcher_update_failed` with the reason.

Two failures of the Stage need a newer Launcher: a Stage that speaks another version of the API, and a list with no Stage for this one. Their pages say how far the newer Launcher is, in the words of the notice, and offer "Restart to update" once it is ready, behind their own button, which stays where it is.

### The address in Sentry

`PERIHELION_SENTRY_DSN` is the DSN of the project [`perihelion`](https://microeinhundert.sentry.io/issues/?project=perihelion) in the organisation `microeinhundert` at Sentry, whose data lies in Germany. It is one address for the Launcher, the Stage it starts and the client of Remote Control within the Launcher ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)).

- **Where it is.** In the project's settings, under [Client Keys (DSN)](https://microeinhundert.sentry.io/settings/projects/perihelion/keys/), for members of the organisation. It has the form `https://<public key>@<host>/<project number>`.
- **How to build with it.** Set it in the environment of the build: `PERIHELION_SENTRY_DSN='<the DSN>' npm run package`. Leave it out of a build that is to report nothing.
- **Who may see it.** Every packaged Launcher holds it, so it is no password: it lets a program send reports and read none. It is not in this repository all the same, since the repository is public and whoever has the address can fill the quota both programs share.
- **When it is misused.** Create a new key on the same page, build the Launcher with it and disable the old one. Launchers built with the old key then report nothing.
- **What the project has to keep on.** "Prevent Storing of IP Addresses", "Data Scrubber" and "Use Default Scrubbers", under Security & Privacy. They come after what both programs take out themselves.
- **In a test**, never this address: a stand-in on `127.0.0.1` takes its place.

### Reports

The Launcher and the Stage can report what goes wrong to Sentry. Nothing is collected or sent before the person says yes, and a build without the address has nothing to ask. A no holds at once: what was collected is thrown away, and what is being sent is broken off.

The answer is kept in `reports.json` ([Where it keeps its files](#where-it-keeps-its-files)), as `{ "areSent": true, "consentId": "<id>" }` or `{ "areSent": false }`. No file, or one that cannot be read, counts as not asked.

Each yes that follows a no, or no answer, has a random id of its own, which the Stage keeps its reports under. So what a Stage left before a no is never sent after a later yes. A yes that was kept without an id is given one as the Launcher starts, and the log says `reports_consent_unkept` where that one cannot be kept. The id is in no report.

The question is a page of its own, which opens once the download has begun, or at the start where the Stage is already there. It holds nothing up: the download goes on, and the header says how far it is and starts the Stage once it is ready. Who starts it without an answer is asked again when the Stage has closed. The warning of flashing light, a failure and a Stage in use come before the question. On every other screen a line at the top right, "Reports are on" or "Reports are off", opens the same page as settings, and an answer or "Close" leads back.

An answer that cannot be saved is said beside the buttons, and the page stays. Where a no can be neither saved nor the yes before it forgotten, nothing is sent until the Launcher quits. The settings then say so and offer "Turn them off" whenever they are opened, until that is saved.

The words are in `reports-words.ts` and `sentry-words.ts` of `src/pages/launcher-page/`, and the guide [What reports hold](../docs/content/docs/%28guides%29/reports.mdx) says at length what the page says in short: it is not linked from the page, since the Launcher opens no other.

What is sent after a yes:

- **Errors**: a crash of the Launcher, of an answer to its page or of its work in the background, an error of its page, up to 50 a run, the end of a process of Electron's, and a Stage that has not got ready within three minutes of its start, in the trace of that start. What can be expected, such as no network, a full disk, a port in use or a Stage that was closed, is no error and only in the log.
- **Logs**: every line of `launcher.log` from then on.
- **Traces**: how long it took to open, to install the Stage, to get a newer one or a newer Launcher, to start the Stage until it answers, and each command to it, "Restart to update" and "Move to Applications" too. All of them are sent, since they are few. A look that finds nothing newer or does not reach the source makes none, and neither does what the Launcher asks a running Stage all the time.
- **The Stage's own reports**: the Launcher starts it with `SENTRY_DSN`, `SENTRY_CONSENT`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_TRACE` and `SENTRY_BAGGAGE`, the last two of which put them into the trace of its start. Without a yes it gets none of them, and never one of the Launcher's own environment.

Both programs report to one project in Sentry. The tag `app` says which one an error or a trace is from, `launcher` or `stage`, and so does the attribute `app` of a line of the log: filter by it. The release is `perihelion-launcher@<version>` or `perihelion-stage@<version>`, and the environment `production` for a packaged Launcher and `development` otherwise.

The Launcher's own reports describe nothing of the Mac. The Stage's do: its chip, memory, graphics processor and version of macOS ([the Stage's reports](../stage/README.md#reports)).

Each text goes through one filter before it leaves, which takes out:

| What                                                                                           | What stands in its place  |
| ---------------------------------------------------------------------------------------------- | ------------------------- |
| The name of the person: the account's, their whole name and each word of it                    | `[user]`                  |
| The name of the machine, on its network and as its owner reads it                              | `[machine]`               |
| The path of the home folder, and of anybody else's                                             | `~`                       |
| The name of a disk, and the temporary folder                                                   | `[volume]`, `[temporary]` |
| IP addresses                                                                                   | `[address]`               |
| Of the address of a page, what follows its `?` or `#`, and a name and password before its host | nothing                   |

A name is found with its accents and without them, and as an address encodes it, by the rule the Stage has too. The Launcher asks the Mac for the whole name and the machine's own as it starts, and goes without one that does not come within a second; `launcher.log` then says `reports_name_unknown`. A number or a sign in the whole name is left, since it stands in too many other texts. A name the Mac does not know may stay, such as a nickname or another person's, and Sentry sees the address a report comes from, as every server does ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)). `launcher.log` itself stays as it is, on this machine.

What is never sent is a picture of the screen, a dump of memory, or what is in the person's files.

### The Opening

A Show that starts from its beginning opens with the [Opening](../docs/content/docs/%28guides%29/lights/opening.mdx), 26 seconds in which the artist's name stands on the LED wall and the [voice](#the-voice) announces it. The Launcher asks for it once the warning of flashing light is answered, on the page "Who is on stage?":

- **Artist** is the name, which the wall shows as it is typed. Without one the wall shows PERIHELION, and the voice welcomes to it.
- **Say it as** is how the voice says the name, where it gets it wrong. The wall does not show it. Without an artist there is nothing to say in another way, and the field waits for one.
- **Opening** turns the Opening off, and on again. The choice holds for every Show and is kept in `opening.json`; the page says so where it cannot be saved, and the choice holds until the Launcher quits. Without the Opening nothing is announced and the Show starts on its first beat.

"Start the Show" takes an artist of at most 120 characters with something in it that shows, and in "Say it as" only what [the voice can say](#the-voice): letters from A to Z, with or without an accent, and digits, about 64 letters long at most, where a digit counts as four. It takes the keyboard to a field that holds another, which says what to do about it, to a screen reader too.

The Show is asked for once, however often Enter or the button is pressed. Where the Stage does not answer a command, it may have carried it out all the same, so the window does not say that it failed: it says "The Stage didn’t answer. If nothing changes, try again, or close the Stage and start it again." until the Stage tells something new. A Stage that takes the start tells of the Show within a fraction of a second. Where it has told nothing after ten seconds, the window says "The Stage hasn’t started the Show. Try again, or close the Stage and start it again.", and the Show can be started once more.

While the Opening plays, the window counts down to the Show's first beat. "Pause" holds the Opening and "Play" goes on from there. "Skip" ends it within a second, and is not offered while it is held. "Start over" on a paused Opening or Show leads back to the page, with the names still in it. A pause, a move on the timeline and the Show starting over by itself never bring the Opening on.

The words are in `show-screens.ts` and `opening-fields.ts` of `src/pages/launcher-page/`.

### The voice

The Launcher announces an artist in a voice of its own: "Ladies and gentlemen." and "Please welcome... Daft Punk!", or "Welcome to Perihelion." where no artist is known. It makes the sound on this Mac, in about two seconds, and sends the name nowhere.

It is the voice Vyrmathrax of the open speech model Phonon 31m ([why these](../../docs/research/announcer-voice.md)). The Launcher does not change its depth. It cuts the silence around the words, evens them out with a light compressor and brings each part to the same peak, -1 dB. The hall's reverb is the Stage's to add.

**How a name is said.** What stands in "Say it as" comes first, then the list of known names in `src/features/announcement/model/known-names.ts` (`deadmau5` is said "dead mouse"), then the name as it is written. An artist whose name the voice cannot say gets the generic words: one with a letter that is not Latin, one of signs alone such as `!!!`, or one that takes too long to say.

**How long a welcome may be.** The Opening's sound leaves a welcome 5 s. The Launcher measures each welcome once the voice has spoken it, and one that lasts longer is not served: the Stage gets the generic words under the same ID, and the window says "The name is too long to say, so the voice welcomes without it." The same holds for one that was kept before, which is measured again when it is asked for.

The Stage speaks no welcome of more than 5.25 s, a quarter of a second over the Launcher's 5, so its own rule does not fire for what the Launcher serves; `stage-room.test.ts` reads both figures from the Stage's source. A name is first held to a weight of 64, a guess by its letters that the fields check before the Show starts; measured, a welcome passes 5 s from a weight of about 45 on ([the figures](../../docs/research/announcer-voice.md#what-the-launcher-does)). A name the voice cannot say with "Say it as" left empty is told the same way: "The voice cannot say this name, so it welcomes without it."

**How the Stage gets it.** The Launcher starts the Stage with `PERIHELION_ANNOUNCEMENTS_PORT`, a port of 127.0.0.1 that is another one at every start. There an announcement has two files:

- `http://127.0.0.1:<port>/<ID>/greeting.wav` is "Ladies and gentlemen."
- `http://127.0.0.1:<port>/<ID>/welcome.wav` is the rest, or the generic words.

Both are WAV files of 24 kHz, 16 bits and one channel. The ID is 64 hexadecimal digits, and the same words have the same one at every start. A request for an announcement that is still being made is answered once it is there. Anything else is refused, with 404 where the address can be read at all: another path, an ID nobody was given, an announcement that could not be made or was given up, and a request a web page makes.

The voice makes one announcement at a time, and Shows that are asked for at once begin one after the other, those without an Opening too. What a Show has begun with, or may have begun with as the Stage did not answer, is made whatever else is asked for, until its Opening has ended or was skipped. Only then is one that still waits given up, as is one whose Show the Stage refused: a person who tries several names waits for one, not for all of them.

**When the Stage speaks it.** The Stage asks for both files as the Show starts and speaks each from the PA at its beat: the greeting on beat 28 and the welcome on beat 36, a bar before the name rises. A file that is not there a quarter of a second before its beat, or that is refused, is left out, and the Stage's log says which and why. So is a greeting that lasts more than 3.75 s and a welcome that lasts more than 5.25 s: the Opening has no more room for them. The Launcher serves neither: its greeting is one sentence of 1.59 s, and it measures every welcome ([How long a welcome may be](#the-voice)).

**When there is no voice.** Nothing waits for it: the Opening plays without the words, and the window says that it does. `launcher.log` then has a line `announcement_failed` with the reason, or `announcements_not_served` where no port could be opened, in which case the Stage gets no variable.

**What it adds to the app** is 70.5 MB, and all of it may be shipped and sold:

| Part                                             | Size    | Licence           |
| ------------------------------------------------ | ------- | ----------------- |
| The model, Phonon 31m by Gradium                 | 64.8 MB | Apache 2.0        |
| The voice, Vyrmathrax of its catalogue           | 0.3 MB  | Apache 2.0        |
| What runs the model, `phonon-tts` in WebAssembly | 5.5 MB  | MIT or Apache 2.0 |

The licences lie in the app's `Contents/Resources/licenses`, with a `notice.txt` that says what each is for. Gradium's other models are not for commercial use: none of them may take this one's place.

### What the packaged app refuses

The packaged app cannot be started as plain Node (`ELECTRON_RUN_AS_NODE`) and ignores `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS` and `--inspect`. It runs only the code of its own archive, and ends as soon as it reads a part of it that was changed.

### Where it keeps its files

Everything is in `~/Library/Application Support/Perihelion`. To start afresh, quit the Launcher and delete that folder.

- `stage/versions/` holds the Stages it installed, each in a folder named after its version, and `stage/archives/` a download that has not ended.
- `stage/history.json` holds which of them have worked and which were set aside. Delete it, while the Launcher is closed, to give a Stage that was set aside another try.
- `stage/accepted-list.json` holds the number of the newest Version list it has accepted. It refuses every older one.
- `launcher/` holds the same for newer builds of the Launcher itself. During a change to one, `launcher/aside/` holds the old app and `launcher/hand-over/` how far the change is. Leave both alone: they are gone once the new build works.
- `announcements/` holds what the [voice](#the-voice) has said, so that a name is spoken once: 32 MB at most, some hundred and fifty names. The ones not asked for the longest go first, and what is missing is made again.
- `opening.json` holds whether the Opening plays before a Show, as `{ "isPlayed": true }` or `{ "isPlayed": false }`. Without the file, or where it cannot be read, it plays.
- `reports.json` holds whether the person agreed to [reports](#reports), and the id of the yes. Without the file, or where it cannot be read, the Launcher asks.
- `launcher.log` is the log of the last run, and the first place to look when something goes wrong. Each start begins it anew and keeps the one before as `launcher.previous.log`. Nothing older is kept. A line `kept_file_unreadable` names in `file` which of `opening.json` and `reports.json` could not be read, and in `reason` why.

### Quitting

The Launcher closes the Stage as it quits and waits for that, 18 seconds at most, and then up to two more for its last reports. Where something hangs longer, it quits all the same and its log says `launcher_quit_unfinished`.

### The design system

The Launcher's interface stands in the repository's [Storybook](../../../../apps/storybook/README.md), under Perihelion and Launcher. `npm run storybook` in this folder opens it alone, where the stories can also be run as tests.

- **Foundations** shows the tokens: colour with its contrast, type, spacing, sizes, strokes and movement, and how the screens follow the gestalt principles. The pages read `src/shared/ui/tokens.css` itself, the names and the comments in it too.
- **Parts** shows every part of `src/shared/ui/` in each of its states, with its shortest and longest text, and says when to use it.
- **Screens** shows every screen, made of the app's own views. "All screens" has them side by side.

Higher contrast and reduced motion can be switched on in the toolbar. Forced colours, which no page can switch on, are shown in the tests alone.

#### Add a part

Add one where the same thing is needed on a second screen, or where a thing has states of its own. Don't add one for a look that a part has already, for a single place on a single screen, or for a space: that is a token.

1. Write the part and its stylesheet in `src/shared/ui/`. Every colour, size, stroke and duration is a token. One that is missing is added to `tokens.css`, under a comment that names it and, after a colon, says what it is for.
2. Write `<part>.stories.tsx` beside it, titled `Parts/<Part>`: its rules in the comment over `meta`, with a last line `@summary` that says what it is for and when to take it or another, a story for each state and for the shortest and longest text, and tests for the keyboard and the smallest window. Find the part by its role, its name or its text, never by its element or class.
3. Give the tag `picture` to the one story that says most about it, run the stories, and look at the picture before you commit it.

A new space also needs an example on the page about spacing, and a new colour its use on the page about colour, or their tests fail. A new screen goes into `tests/helpers/held-screens.ts`, `tests/helpers/held-launcher-screens.ts` for one that hangs on a newer Launcher, or `tests/helpers/measured-screens.ts` first, which the test of the layout measures, and then gets its story in `src/pages/launcher-page/`.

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
- **The voice does not say every name right.** It reads a name as an English speaker would. Only Daft Punk has been heard by a person in this voice. A name it gets wrong needs its "Say it as", or a line in the list of known names.
- **It forgets the names as it quits.** The artist and how the name is said are typed again after that, until Tracks bring them along.
- **Any program on this Mac can ask for an announcement**, since the port asks for no password. It has to know the ID, which it can work out where it guesses the artist.
- **A report on its way may still arrive after a no**, where the network already has it. A Stage that runs or is just starting keeps what it was started with, and reports until it is closed.
- **Sentry sees the address a report comes from**, as every server does. It is told not to keep it, but may derive a city from it, which only the project's settings in Sentry stop.
- **Its page's stacks cannot be read.** The build makes the page's scripts small and writes no source maps, so a frame there names a short name in a file of the build. Those of the main program keep the names of the functions, but give the line in a file of the build. Both need source maps, uploaded to Sentry with each release.
- **A crash of Electron's own code is not reported** where it ends the main program: nothing is left to report it.
- **It runs on Apple silicon alone.** Linux comes later.

## Development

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

`npm run test:coverage` also builds the Launcher and opens it in Electron, with a stand-in for the Stage, on ports of its own. Each Launcher the tests open is built once in a run, when the first of them asks for it (`tests/helpers/served-builds.ts`), and all of them share that build, whose files nobody can change. Those tests are skipped where Electron's program is not downloaded: `npx install-electron` at the repository's root gets it.

The tests of the real voice are skipped where `voice/` is not there, as in CI: `node src/app/cli.ts fetch-voice` gets it. They hold the voice to the very bytes the owner chose it by, in a program that may not use the network. Whoever changes how it sounds on purpose, a new version of `phonon-tts` included, listens to it, writes the new hashes into `tests/files/real-voice.test.ts` and raises `VOICE_VERSION` in `voice-files.ts`, so that every kept announcement is made again.

`npm test` also opens the built page in headless Chromium, under the policy the Launcher sends with it (`src/app/lib/content-policy.ts`), works it from the download to a page error, and fails on whatever the policy refuses. It runs every story there too (`npx playwright install --only-shell chromium`, once), looks into [its accessibility](../../../../apps/storybook/README.md#what-is-tested-of-accessibility), with what a screen reader is given kept in `tests/accessibility/`, and compares the pictures of those that have one with `tests/pictures/`. A part or a screen without a story fails, as does a value in a part's stylesheet that should be a token. `npm test -- run --project stories` runs them alone, and with `--update` it keeps the pictures and the texts they have now. The files to run come before `--update`, which takes a word after it for its own value and then keeps nothing, without a word:

```sh
npm test -- run --project stories src/shared/ui/notice.stories.tsx --update
```

A change to the Launcher adds a changeset for `@microeinhundert/docs`, an empty one where no story changes, since its stories are part of the [published site](../../../../apps/storybook/README.md#usage).
