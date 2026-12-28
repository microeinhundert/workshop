# @microeinhundert/perihelion-launcher

The Launcher is the desktop app people play Perihelion with. It downloads the Stage when it is first opened, starts and stops it, warns of its flashing lights, opens its Show with an artist's name, and plays, pauses and seeks it. It is an Electron app for Macs with Apple silicon, built with Effect on React Router ([ADR 0039](../../docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)). It is private.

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
npm run package   # build it and make the app people download, in release/
```

`dev` and `package` also fetch the [voice](#the-voice) the first time, 65 MB into `voice/`, and need the network for it once. `node src/app/cli.ts fetch-voice` does only that.

The Launcher needs a source to download the Stage from, or it says that it has none:

```sh
export PERIHELION_STAGE_RELEASES=https://example.com/stage/releases.json
export PERIHELION_STAGE_KEY=<the public key create-key printed>
npm run package
```

### Publish a Stage

1. **Create the key**, once. The command writes the private key into a new file that only you can read, and prints the public key, which is the value of `PERIHELION_STAGE_KEY`:

   ```sh
   node src/app/cli.ts create-key --private-key ~/perihelion-stage.key
   ```

   Keep the private key out of the repository, and keep a copy of it in a safe place: a Launcher trusts only the key it was built with, so a lost key means a new Launcher for everyone.

2. **Pack the Stage** as a `.tar.gz` that holds the packaged Unreal app, under a name with its version, such as `stage-1.4.0.tar.gz`. `--executable` below is the path of the app's program inside it.

3. **Attach the archive to a GitHub Release** of this repository, and publish the release: the files of a draft are not public. GitHub takes files of less than 2 GiB.

4. **Sign the list** that names it, with the address of the attached file, as the release's page links it. The command reads the archive on your disk, unpacks it once to prove that the Launcher can, and asks nothing of the address:

   ```sh
   node src/app/cli.ts sign-release \
     --private-key ~/perihelion-stage.key \
     --archive stage-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/stage-1.4.0.tar.gz" \
     --executable Perihelion.app/Contents/MacOS/Perihelion \
     --stage-version 1.4.0 \
     --api-version 12 \
     --platform darwin-arm64 \
     --list releases.json
   ```

   `--api-version` is the version of the Remote Control API that Stage speaks, which `npm run unreal:remote -- get-api` prints in the [Stage's workspace](../stage/README.md) while it runs. A Launcher downloads only a Stage that speaks its own version.

   Sign the very file you attached. A Launcher throws away an archive with other bytes, and the same Stage packed again has others.

5. **Commit the list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub: a Launcher that reads the list earlier cannot install the Stage. The value of `PERIHELION_STAGE_RELEASES` is the list's address there, `https://raw.githubusercontent.com/<owner>/<repository>/main/<path of the list>`.

Both files can also lie in one folder of any server: leave `--archive-address` out, and upload the archive first and the list after it. The server should answer range requests, so that a broken download goes on where it stopped.

## Reference

### Settings

| Variable                    | What it is                                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PERIHELION_STAGE_RELEASES` | The address of the signed list of versions: `https`, or `http` on this machine (`localhost`, `127.0.0.1` or `[::1]`).  |
| `PERIHELION_STAGE_KEY`      | The Ed25519 public key that has to have signed the list, as `create-key` prints it. It is no secret.                   |
| `PERIHELION_SENTRY_DSN`     | The address (DSN) of the project in Sentry the Launcher and the Stage report to. Without it, neither reports anything. |

Set the first two or neither: one without the other fails the build, as an address that is none of a project in Sentry does. An empty variable counts as not set. A build keeps them all, and a packaged Launcher reads nothing else. One started with `npm run dev` reads them from its environment too, which then takes the place of what was built in.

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
- **Traces**: how long it took to open, to install the Stage, to start it until it answers, and each command to it. All of them are sent, since only a person's doing begins one. What the Launcher asks a running Stage all the time makes none.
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

**How a name is said.** What stands in "Say it as" comes first, then the list of known names in `src/features/announcement/model/known-names.ts` (`deadmau5` is said "dead mouse"), then the name as it is written. An artist whose name the voice cannot say gets the generic words: one with a letter that is not Latin, one of signs alone such as `!!!`, or one that takes longer than about five seconds.

**How the Stage gets it.** The Launcher starts the Stage with `PERIHELION_ANNOUNCEMENTS_PORT`, a port of 127.0.0.1 that is another one at every start. There an announcement has two files:

- `http://127.0.0.1:<port>/<ID>/greeting.wav` is "Ladies and gentlemen."
- `http://127.0.0.1:<port>/<ID>/welcome.wav` is the rest, or the generic words.

Both are WAV files of 24 kHz, 16 bits and one channel. The ID is 64 hexadecimal digits, and the same words have the same one at every start. A request for an announcement that is still being made is answered once it is there. Anything else is refused, with 404 where the address can be read at all: another path, an ID nobody was given, an announcement that could not be made or was given up, and a request a web page makes.

The voice makes one announcement at a time, and Shows that are asked for at once begin one after the other, those without an Opening too. What a Show has begun with, or may have begun with as the Stage did not answer, is made whatever else is asked for, until its Opening has ended or was skipped. Only then is one that still waits given up, as is one whose Show the Stage refused: a person who tries several names waits for one, not for all of them.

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

- `stage/versions/` holds the Stage it installed, in a folder named after its version, and `stage/archives/` a download that has not ended. Stages of earlier versions stay in `stage/versions/`: delete their folders by hand if you want the room back, while the Launcher is closed.
- `announcements/` holds what the [voice](#the-voice) has said, so that a name is spoken once: 32 MB at most, some hundred and fifty names. The ones not asked for the longest go first, and what is missing is made again.
- `opening.json` holds whether the Opening plays before a Show, as `{ "isPlayed": true }` or `{ "isPlayed": false }`. Without the file, or where it cannot be read, it plays.
- `reports.json` holds whether the person agreed to [reports](#reports), and the id of the yes. Without the file, or where it cannot be read, the Launcher asks.
- `launcher.log` is the log of the last run, and the first place to look when something goes wrong. Each start begins it anew. A line `kept_file_unreadable` names in `file` which of `opening.json` and `reports.json` could not be read, and in `reason` why.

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

A new space also needs an example on the page about spacing, and a new colour its use on the page about colour, or their tests fail. A new screen goes into `tests/helpers/held-screens.ts` or `tests/helpers/measured-screens.ts` first, which the test of the layout measures, and then gets its story in `src/pages/launcher-page/`.

## Limits

- **It is not signed by a known developer.** macOS stops a downloaded copy until the person allows it once, in System Settings under Privacy & Security.
- **It does not update.** A new version of the Launcher is downloaded by hand. An installed Stage stays as it is until a Launcher comes that speaks another version of its API. That Launcher downloads a Stage of its own and does not remove the earlier one ([Where it keeps its files](#where-it-keeps-its-files)).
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

`npm run test:coverage` also builds the Launcher and opens it in Electron, with a stand-in for the Stage, on ports of its own. Each Launcher the tests open is built once in a run, when the first of them asks for it (`tests/helpers/served-builds.ts`), and all of them share that build, whose files nobody can change. Those tests are skipped where Electron's program is not downloaded: `npx install-electron` at the repository's root gets it.

The tests of the real voice are skipped where `voice/` is not there, as in CI: `node src/app/cli.ts fetch-voice` gets it. They hold the voice to the very bytes the owner chose it by, in a program that may not use the network. Whoever changes how it sounds on purpose, a new version of `phonon-tts` included, listens to it, writes the new hashes into `tests/files/real-voice.test.ts` and raises `VOICE_VERSION` in `voice-files.ts`, so that every kept announcement is made again.

`npm test` also opens the built page in headless Chromium, under the policy the Launcher sends with it (`src/app/lib/content-policy.ts`), works it from the download to a page error, and fails on whatever the policy refuses. It runs every story there too (`npx playwright install --only-shell chromium`, once), looks into [its accessibility](../../../../apps/storybook/README.md#what-is-tested-of-accessibility), with what a screen reader is given kept in `tests/accessibility/`, and compares the pictures of those that have one with `tests/pictures/`. A part or a screen without a story fails, as does a value in a part's stylesheet that should be a token. `npm test -- run --project stories` runs them alone, and `--update` after it keeps the pictures and the texts they have now. A change to the Launcher adds a changeset for `@microeinhundert/docs`, an empty one where no story changes, since its stories are part of the [published site](../../../../apps/storybook/README.md#usage).
