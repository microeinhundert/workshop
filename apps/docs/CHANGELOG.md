# @microeinhundert/docs

## 0.2.2

### Patch Changes

- 446a331: In the Storybook, the stories of the dashboard and of the map have a dark background on a dark system. Until now their light text stood on a light one.
- 446a331: In the Storybook, the blocks of the map keep what belongs together closer than what does not, and a part no longer touches the edge of its window.

## 0.2.1

### Patch Changes

- c64aeba: The example changesets in the docs always show the lines at their head in colour. Before, a page could be published with them in plain text.
- 263ed76: The Storybook shows the parts of the Dashboard, the page on which the owner of this repository follows its agent sessions, with invented documents. The map of work has a part of its own there, light and dark.
- 4fc86a9: What a page's description quotes as code is set as code, instead of standing between backticks.
- cfb4bfb: The Storybook of the Launcher shows what it says of a Stage that takes the start of a Show and begins none.
- fabee99: The Storybook shows the Launcher in Roboto Flex, the typeface it now brings with it, so its parts and screens look the same on every system. A story waits for the typefaces of its stylesheet before it is drawn.
- ea7fd73: A long pattern in a table also breaks at a property it leaves out (`\P{L}`) and after one named with a value (`\p{Script=Latin}`).
- 7778730: Perihelion's guide to the effects and its reference say what `FlameLevel` and `JetMask` do where a request leaves them out. An effect of the Stage now fires from its `StartSeconds` alone at every moment of the Show, as the guide said it does. The guide also says how high the sparks fly, where its table had an empty cell.
- 1cce3f0: Perihelion's guides show a request for the sparks, the CO2 jets, the smoke machines, a Cue, the baffles, a laser tunnel and a laser wave. Those and the Rails in red, the gradient, the wash, the confetti, the aurora and the effects on a layer have a picture of the stage beside them.
- fabee99: The guides to Perihelion's limit on flicker, its strobes and its pictures say the limit's new number: the Stage plays eleven flashes in any five seconds, one on every beat at 128 BPM, where it played five. Three in any second, 334 ms apart, stay as they were. The guide says plainly that a run of flashes longer than five seconds is no longer stopped.
- ad4ecb3: The guides of Perihelion say what the Stage needs on Linux as well as on a Mac, and what they tell about your computer, such as what a report holds, is true on both.
- d51d9c9: The guide to Perihelion's Opening shows the Opening as the Stage plays it now: the artist's name in wide capitals across a black sun with a burning rim, in copper light. Every other picture of the Stage is taken again too.
- fabee99: The Storybook gains the Launcher's screens of the Opening: the page that asks who is on stage, and the Opening while it plays and while it is paused, also where the voice welcomes without a name that is too long to say or that it cannot say. They bring four new parts, a text field, a switch, the row they stand in and words that only a screen reader tells. The guide to the Opening says what the Launcher does by itself, and that the Opening is heard. On a phone, a long pattern in a table breaks between its parts, and no longer inside a word.
- 2346ed0: A result of the search stays in its place while the list opens. Before, it could move away under a press, which then did nothing or opened the page of the result beside it.
- 263ed76: The tests of the Storybook's stories no longer take the words of the story before for a message that is read out twice.

## 0.2.0

### Minor Changes

- a18be76: The docs of every project now have a Glossary page, and a page links a word to it where it first uses it. The same kind of page has the same title, address and parts in every project: get started, the command line, troubleshooting and the landing page.

### Patch Changes

- 95c852c: Every page of a package's docs shows the version it covers beside the project's name, and so do `llms.txt` and the Markdown of each page. A package without a release says so instead.
- 95aa889: The harness-kit guides are written anew. You get from an empty folder to a refused call with every output on the page, find each built-in Policy by what it guards, and look a message up in one troubleshooting page.
- 1a54a01: The first page of the documentation shows the released version of each package, and each entry is one link you can press anywhere. No page of the documentation or the Storybook is listed by search engines any more, and the sitemaps go, that of a package with its next release.
- 2b495b3: The Storybook of Perihelion's Launcher shows what a newer Launcher does where a Stage needs one: the screens for a Stage of another version and for a computer without a Stage say how far the newer Launcher is, with "Restart to update" once one is ready. The notice says when a newer Launcher did not work and was set aside, and a screen shows what is said where it can't take over.
- 2b495b3: The Storybook of Perihelion's Launcher shows how a Launcher moves itself to the Applications folder where it can't update: with the button, while it moves, and what it says where another one lies there or the move fails. On the two screens that only a newer Launcher helps out of, the button that brings one now joins behind the screen's own, which stays in its place. A ready Stage is named as "Stage 1.4.0", so its version isn't taken for the Launcher's.
- 2b495b3: The Storybook of Perihelion's Launcher shows how the notice at the top right answers. A restart or a move that can't be made is said over the button that was pressed, in place of its words, and nothing moves as it comes. The notice counts a Stage that arrives also while the Launcher could move. After a move, it says that the Launcher you opened before can be deleted. It says when macOS didn't let a newer Launcher into its place. The page of the part Page names how wide a button on a page is.
- 2b495b3: The stories of the Launcher's notice show that Escape with another key leaves its details open, and that a press elsewhere hides them once it is let go. The notice, its panel and the copy button name for an agent what each is for.
- 2b495b3: The Storybook of Perihelion's Launcher shows how a newer Launcher arrives: its notice carries the Launcher's news beside the Stage's, with "Restart to update" once one is ready, and says what to do where the Launcher cannot update itself. The page on what reports hold names the arrival of a newer Launcher among the times it sends.
- 2b495b3: The Storybook of Perihelion's Launcher gains the button that copies a text, and its notice now shows the versions of the Launcher and the Stage, with that button beside them, on every screen.
- 8e6fb0c: Every page of a package's docs links the package on npm beside the GitHub link.
- 1ad3c7c: Perihelion's guides show every request as JSON, as a client program and as a shell command, each checked to send the same request; where the command line has no form of a request, its tab says why.
- f5cd00e: Perihelion's guides start with a first request and add one idea a page. Effects, masks, stored pictures, panels, beams and the flames have pages of their own, each refusal stands with its request and its fix, and the pages "From a shell" and "What the Stage refuses" are now "The command line" and part of "Troubleshooting".
- aa8f0e5: The release-kit guides are written anew. You get from an empty folder to a passing check without an account, then to a first release, and meet lanes, prerelease trains and follow-on releases when you need them. Every page shows the output you will see, and the configuration, the release workflow and the command line have pages of their own.
- 2b495b3: The Storybook of Perihelion's Launcher shows what the notice says where a newer Stage was set aside, and where one waits for room on the disk. A notice at rest no longer has a trace of the light at the edges of its letters.
- 2b495b3: The Storybook of Perihelion's Launcher gains the notice that says how far a newer Stage is: the part in each of its states, and the screens it is most often seen on. The page on what reports hold names the arrival of a newer Stage among the times the Launcher sends.
- 2b495b3: The Storybook of Perihelion's Launcher shows the words for a list of downloads the Launcher does not trust, which are now true of an older list and of another product's too.
- b78c644: The workspace-checks guides are written anew. You get to a passing run from an empty folder, look a problem up to find the Check that reports it, and see for every built-in Check a broken file, the output and the fix. Sharing one configuration, running in CI, running from a program and troubleshooting have pages of their own.
- 8271004: The docs of each package now describe the version npm installs as `latest`, built from the commit it was published from, and the site lists those versions in `releases.json`. Every install command in them names that version.
- ed5299b: `llms.txt` gives the version its pages cover as its summary, where a coding agent looks for it.
- Follows [`@microeinhundert/workspace-checks` 0.2.2](https://github.com/microeinhundert/workshop/releases/tag/workspace-checks%400.2.2).

## 0.1.6

### Patch Changes

- 9420a3b: On a phone, the commands and answers in a landing page's demo break between their words, so a package name or a file name is no longer cut in two where a line has room for it.
- 53f4aa0: release-kit's docs say which dependency updates need no changeset, and how to release a security fix at once, on the page "The pull request check".
- 2e8af26: On a page that failed to load, "Load it again" is a link to the page's own address, so it can be opened in a new tab or copied. On a phone, a short page is as tall as what the browser's bars leave of the screen, and no longer scrolls by their height.
- 15fa2a9: Every page marks what the keyboard is on with one ring in the project's accent: clear of the edge, round, never cut off, and never drawn after a click. The opening of a landing page with a picture behind it gives the picture the whole width and the room above the words, and Perihelion's shows its stage as it looks now.

  A table of three columns or more reads on a phone as one record per row, and none is cut at a laptop's width. An address without a page, below the docs too, answers with a page that says so and leads on, as does a page that fails to load. A search without a result says what to try, code that is wider than its box fades at the edge it goes on beyond, a landing page's command shows whole on a phone, and its texts set what they quote between backticks as code.

- cedb0d4: harness-kit's page on formatting names every configuration file its `oxfmt` preset formats by, the `oxfmt.config.ts` and `oxfmt.config.mts` it left out among them, and shows how a Vite+ project gives the preset the `fmt` block of its `vite.config.ts`.
- ca7f18a: The sites run on Fumadocs 17. Code is coloured by its new highlighter, so some colours in the examples change: a command's name is purple, and brackets and commas are quiet. The keyboard shows where it is in the sidebar's list of pages with the same ring as everywhere else.
- 7ed586b: The Launcher's stories in the Storybook show its timeline as it works now, and name for an agent what each of its parts is for: a key that is held down moves it on and is let go of once, as it comes up, and the steps of a screen reader move the Show a moment after the last one.
- 3a94ff3: A page can show a screen of an app as it is now, live from the Storybook, in the page's light or dark. It loads as you come near it and moves nothing, and where it cannot load, a sentence with a link stands in its place. Perihelion's docs show the Launcher so: its question about reports, its page for turning them on or off, and its warning of flashing lights.
- 15fa2a9: The site gains the docs of Perihelion at `/perihelion/`: how to program the stage's lights and screens, its Remote Control over HTTP and WebSocket, the typed client and the command line, with a reference generated from the client's schemas. A project's landing page now says in its own words what its install command, its highlights and its demo are, and may show its picture across the whole opening.
- cedb0d4: harness-kit's presets reference gives every formatter and linter preset a section of its own: the command on one line, ready to copy, and below it only what applies to that preset. The two wide tables broke a command in the middle of a word.
- 5afc492: release-kit's docs gain the page "Files" at `/release-kit/docs/targets/files`: how to attach programs, archives and other files to a GitHub Release, from the configuration to the published release, with four examples. The pages on the workflow, approval, status and troubleshooting cover them too.
- 9420a3b: release-kit's docs show release pull requests with their new titles, such as `chore(release): widgets: @acme/widgets 1.4.0`.
- e50ee9c: The site gains the Storybook at `/storybook/`: the interface of every project, each part in all its states, to look at and to try. It begins with the design system of Perihelion's Launcher: its tokens, its parts and all of its screens. The first page lists it below the projects.
- cedb0d4: A long value in a table breaks where you would break it, after a comma, a slash or the bar between two choices, and no longer in the middle of a word. On a tablet, a table of three columns or more reads as one record per row, as it does on a phone, instead of running off its edge. On a small phone, a long name in a table of two columns breaks between its words, so both columns stay in view.
- 5bbe08d: In the stories of Perihelion's Launcher the keyboard reaches the buttons of a poster from left to right, in the order they stand.
- 5bbe08d: The Storybook looks like the rest of the site, light or dark as your system is, and its name leads back to the site. The stories get the room: the panel is closed until you open it, and a screen is shown whole in a small window, too.
- 7444b16: Storybook: the panel you opened and the width you gave the list stay as they are when your system changes between light and dark
- 5bbe08d: Storybook: the way back to the site at the top of the list lines up with the search field below it, and its name stands out from the entries
- 5bbe08d: On the Storybook's pages a part stands in a box as high as the part itself, and no text is too pale to read. A test that a page cannot run by itself is no longer listed as failed.

## 0.1.5

### Patch Changes

- 41fe776: Every docs page links the repository on GitHub, read from the `repository` field of the root `package.json`.

## 0.1.4

### Patch Changes

- 158b70c: The harness-kit docs gain the guide "Commands the kit cannot read", on the `unresolvedCommands` mode and log, linked from the configuration, protection, paths and agent-commands pages.

## 0.1.3

### Patch Changes

- c193e63: harness-kit's docs gain a guide on writing commands the kit can read, and say that the agent reads a question's reason as well as the user.
- 6c8a12a: A docs app's build records the hash of the page and example files it was built from (`dist/sources.sha256`), and the built-site suites compare that record with the files by content instead of by modification time, so a build the Turborepo cache restores beside a fresh checkout is no longer read as stale.
- 6c8a12a: The shell renders a kit's configuration reference page from a JSON Schema (`configurationReferencePage`); a docs app passes its intro and how its sections are named.
- 6c8a12a: The shell now owns the generation of a kit's reference pages: a docs app passes `referenceGenerator` its printer, its decoder and its pages, and runs `generatedPagesMain` as its `cli.ts`, instead of copying both.
- 6c8a12a: The docs shell tells a real path of the repository from an example path in its internal-names check, `contributionSuite` takes `minimumPages` as "at least", and the fixture has the two tabs of a contribution (the suite helper `docsLlmsSuite` is now `pageMarkdownSuite`).

## 0.1.2

### Patch Changes

- 1efcc14: The guides gain what only the packages' READMEs said. release-kit: the workflow's inputs, secret and permissions per job, the temporary tag the verify job runs CI on, where a `release.config.ts` must sit, how it is loaded, what a manual run without inputs does, approving on npmjs.com, what `setup` deletes and what the npm token must be allowed to do. harness-kit: what a version bump means for a configuration, the `latest` and `next` channels and where to read what changed. workspace-checks: the shape of `--json`, the failures a program handles, the package's exports and where a Check written in code resolves its paths.
- e541217: Each of the three suites that drive a browser over a docs contribution's built site has a test file of its own, so `contributionSuite` registers only the generic checks that drive no browser. The site's pages are unchanged.
- 5826731: The site gains workspace-checks' docs at `/workspace-checks/`: getting started, the configuration, the baseline, the built-in Checks, writing your own Checks, the command line with its exit codes, how it differs from the harness kit, and a reference of every command, configuration key and built-in Check generated from its code. A type in a generated reference that is an alternative of the same type more than once is written once (`object[]`, not `(object | object)[]`).

## 0.1.1

### Patch Changes

- 818bc04: The shell owns the layout of a docs contribution: `docsContributionConfig` gives a contribution's `vite.config.ts` its lint exemptions and test run (with a global setup that runs the project's page generator), `contributionSuite` registers every generic check in one test file, `markFavicon` builds the favicon from the mark's data, and `schema-reference` reads a JSON Schema for the reference pages. The site's pages are unchanged.
- Follows [`@microeinhundert/harness-kit` 1.1.2](https://github.com/microeinhundert/workshop/releases/tag/harness-kit%401.1.2).
- Follows [`@microeinhundert/release-kit` 0.1.0](https://github.com/microeinhundert/workshop/releases/tag/release-kit%400.1.0).

## 0.1.0

### Minor Changes

- The first release of the docs site through the release tool: the docs shell and every project's docs, assembled into one GitHub Pages site, built once into the release's site tarball and deployed from its GitHub Release. The site is released again after every release of a package it documents.
