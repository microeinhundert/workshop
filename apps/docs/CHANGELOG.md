# @microeinhundert/docs

## 0.1.6

### Patch Changes

- 15fa2a9: Every page marks what the keyboard is on with one ring in the project's accent: clear of the edge, round, never cut off, and never drawn after a click. The opening of a landing page with a picture behind it gives the picture the whole width and the room above the words, and Perihelion's shows its stage as it looks now.

  A table of three columns or more reads on a phone as one record per row, and none is cut at a laptop's width. An address without a page, below the docs too, answers with a page that says so and leads on, as does a page that fails to load. A search without a result says what to try, code that is wider than its box fades at the edge it goes on beyond, a landing page's command shows whole on a phone, and its texts set what they quote between backticks as code.
- 15fa2a9: The site gains the docs of Perihelion at `/perihelion/`: how to program the stage's lights and screens, its Remote Control over HTTP and WebSocket, the typed client and the command line, with a reference generated from the client's schemas. A project's landing page now says in its own words what its install command, its highlights and its demo are, and may show its picture across the whole opening.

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
