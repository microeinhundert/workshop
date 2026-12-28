# Faults are reported to Sentry once a person agrees

- Status: accepted
- Date: 2026-12-27
- Issue: #3017

## Context

The **Launcher** and the **Stage** run on other people's Macs, where nobody sees what fails. The owner has to learn of a fault with its stack, the log before it and, where the Stage started slowly, where the time went. All of it comes from a person's own machine, whose files, names and network concern nobody else.

The Stage is an Unreal project, and Sentry has a plugin for Unreal. Its newest version, 1.29.0, is built for 5.8, and its backend for the Mac that uses Sentry's C++ SDK is marked experimental.

## Decision

- **Asked once.** The Launcher asks once whether reports may be sent, and the answer can be changed later. Before a yes, and after a no, neither program sends anything, and what was collected is thrown away; only a Stage that runs at the no reports until it is closed. A no that cannot be saved holds until the Launcher quits, and the Launcher says so and offers it again. The question says in a few words what is sent, what is removed and what is never sent, a yes and a no look alike, and it holds up neither the download nor the start. A build without an address in Sentry asks nothing.
- **One project in Sentry for both programs**, whose address is set as the Launcher is built (`PERIHELION_SENTRY_DSN`). There is one place to look, and the trace of a start runs through both programs. Everything sent says which it comes from: a tag `app` on each error and trace, and an attribute `app` on each line of the log, `launcher` or `stage`. A fault of the Stage also adds `stage` to what Sentry groups by (the fingerprint `{{ default }}`, `stage`), so no issue ever holds faults of both.
- **The Launcher decides for the Stage.** The Stage knows of no answer: it reports where it finds `SENTRY_DSN` in its environment, which the Launcher sets only after a yes. `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_TRACE` and `SENTRY_BAGGAGE` say as what it reports. A Stage without the address starts nothing of Sentry's and deletes what an earlier run left to send.
- **Each yes has an id of its own.** A yes that follows anything but a yes gets a random one, which the Launcher keeps beside it and gives the Stage as `SENTRY_CONSENT`. The Stage keeps its reports in a folder named after it, and deletes at its start whatever lies outside that folder. So what is left from before a no is not sent after a later yes, though no Stage started in between. The id is in no report.
- **The Stage's faults and starts describe the Mac**, since a fault of the graphics cannot be judged without it: the chip and its number of cores, the memory, the name and the maker of the graphics processor, the version and the build of macOS and its kernel's version, and beside them the versions of the engine and the plugin and the kind of build. A line of its log names macOS and its version alone. The Launcher describes nothing of the Mac. The question names the chip, the memory and the version of macOS; the guide names all of it.
- **Taken out of every text before it leaves, by both programs:** the names of the person (the account's, their whole name and its words) and of the machine (on its network and as shown), the home folder of anyone in any path, the names of disks, the temporary folder, IP addresses, and of the address of a page what follows its `?` or `#` and a name and password. What a report is filed under, its version and environment, stays as it is given. Some names cannot be found, and Sentry sees the address a report comes from (Consequences), so the question says that they are removed and not that they are never sent.
- **Never sent, by either program:** screenshots, what is in the person's files, a log as a file, dumps of memory, command lines and the state of the game. Session tracking is off in the Stage.
- **The Launcher and the client of Remote Control** report through `@microeinhundert/sentry`. The client installs nothing: it names its spans and its failures, and they are reported where the program that uses it provides Sentry.
- **The Stage** reports through Sentry's plugin for Unreal on its native backend, the C++ SDK.
  - **Fetched, not committed.** `npm run unreal:sentry` downloads the pinned archive, holds it to its size and hash, keeps the part for the Mac and applies a small patch. The Stage builds, tests and runs without the plugin too, and then reports nothing.
  - **Behind one port.** The game knows only `IReporter`. Every file that knows Sentry's plugin, its SDK, its variables or the form of its reports has Sentry in its name.
  - **A crash waits for the next start.** In a crash Sentry's own program writes the report, with the whole path of every module, and would send it at once, past everything that cleans. So it hands the report to a program that does nothing (`/usr/bin/true`), the report stays on the disk, and the next start takes the event alone out of it, cleans that and sends it.
  - **All else is cleaned as it is sent**, in the handlers the SDK calls for an event, a breadcrumb, a line of the log and a trace. What cannot be cleaned is dropped.
  - **Only in a game that a person plays.** The editor, a commandlet, a test and an unattended run report nothing.

## Considered options

- **Sentry's Cocoa backend for the Stage.** Rejected: it is the plugin's default on the Mac, but the owner asked for the C++ SDK, which also gives us the options we clean with.
- **To send a crash at once.** Rejected: the program that sends it runs outside the Stage, so no code of ours sees the report before it leaves, and the paths of its modules hold the home folder.
- **To commit the plugin.** Rejected: the archive has 353 MB, and even the part we keep is somebody else's code that would have to be reviewed and kept up to date here.
- **A project in Sentry for each program.** Rejected: whoever looks into a slow or failed start has to look in two places, though both programs took part in it.
- **To keep the id of the last yes in a file beside one folder of reports**, and to empty the folder where another comes. Rejected: a Stage from before the no may still run, or Sentry's own program may still write its crash, once a later Stage has emptied the folder, and the report then lies under the later yes. With a folder for each yes it lies where no later run looks, even where it cannot be deleted.
- **The engine's own crash reporter.** It sends to Epic, and has neither traces nor logs.

## Consequences

- **A crash is known only when the Stage starts again**, with the person's yes still standing. A person who never starts it again never reports it.
- **After a no, the reports the Stage left stay on the person's own disk, uncleaned, until its next start**, since only the Stage deletes them. They are never sent, whatever the answer is by then.
- **A crash that an earlier version of the Stage left is not sent**, since it lies under no yes. The first start of this version deletes it.
- **The start is covered only in part.** The plugin runs from the start of the engine's subsystems on. A fault before that, while the settings are read, the renderer starts and the modules load, is not reported, though the start's trace measures that time.
- **A hang is noticed only after the first frame.** The plugin's watchdog begins with the first frame that ends. Beginning earlier would report every slow start as a hang, since loading the map alone took between 3 and 12 seconds. A Stage that hangs before is noticed by the Launcher alone: it gives a start three minutes, then ends the Stage and sends an error of its own (`StageNeverReady`) in the failed trace of that start, and a line of its log, which say that the Stage never answered and not where it hung.
- **The engine's own crash window stays out of the package.** The engine packs the program behind it only where the packaging asks (`-CrashReporter`), which is off by default. With it, a crash would open a window whose button sends Epic the stack, a dump of the memory, the command line, identifiers of the Mac and of the Epic account and, unless the person unticks it, the log, which our question does not cover. Without it the window cannot open and nothing goes to Epic; the engine still writes such a report to the person's disk, where it stays. So the packaging never asks for that program. This is read from the engine's source, and what a report holds from one it wrote here, since no packaged Stage exists yet (#2921). A Stage started from the project uses the editor's programs, and opens the window.
- **Some names cannot be found.** Both programs know the names of the person and of the machine, and take them out as words, also with an s or a number behind them. A name with a letter outside ASCII goes wherever it stands. What stays is a single Latin letter, a number or a sign in the whole name, a name of two Latin letters in other capitals than the account's, a Latin name grown together with other letters or with another ending, a part of a name that the account writes without a space, and a name the Mac does not hold, such as a nickname or another person's. In the Stage, a name with a letter outside ASCII also stays where an address encodes it (`J%C3%B6rg`). The Launcher finds that, and misses the names the Mac does not tell it within a second.
- **Stacks have to be read against symbols**: an ensure's holds addresses alone, and a crash's the names of the functions the build still exports. Nothing uploads symbols yet: that needs the packaged Stage (#2921).
- **Sentry sees the address a report comes from**, as every server does. The owner turns on "Prevent Storing of IP Addresses" in the project.
- **Both programs share one quota.** A Stage that logs or fails without end can use up what the Launcher's reports need too. The bound on the Stage's log is the guard. An alert that is meant for one program needs the tag `app` as its filter.
- **A new version of the plugin** means a new hash, a patch that applies again, and reading anew what it collects.
