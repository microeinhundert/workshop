# @microeinhundert/docs: agent instructions

These add to the root [`AGENTS.md`](../../AGENTS.md). The next section holds for every project's docs app; the rest is for changing the shell.

## What every project's docs hold to

A docs app's own `AGENTS.md` adds what is true of its site alone. How it plugs into the shell (the contribution module, `vite.config.ts`, the base path, the shared suites) is the [README](README.md).

- **Two tabs.** The guides (`content/docs/(guides)/`, written by hand, in the order a newcomer learns) and the API reference (`content/docs/reference/`), and nothing outside them. A guide links to the reference rather than repeating it.
- **The reference is generated and not committed.** It comes from the code (the command tree, the configuration's JSON Schema with each key's `description`), and `npm run build` and `npm run dev` generate it first. What it should say better is changed in the code.
- **The guides move with the public surface.** A module that holds what the project's users meet (a command or flag, a key of the configuration, an export, a field of an API) has the line `// @public-surface: <why>` at its top, and a change to it updates the guides that cover it in the same change. A new such module gets the line, and nothing else lists it. `repository-checks public-surface` fails where a marked module changed, no page did and no line says why.
- **What a page names exists.** A test of the project fails when a page names a command, a flag, a key or a function the code lacks.
- **Examples are files.** They lie in `examples/`, are embedded with `<include>`, and are held to the code by the type check, or by a test where they are data.
- **The guides follow the `writing-user-docs` skill** and the words of the project's `GLOSSARY.md`. No test holds [their wording](../../docs/conventions/tests.md#wording-has-no-test).
- **The docs of a published package name nothing internal**, since people outside the repository read them: no source path, no other package of the repository and no path into one (`internalMentionsIn` finds them in the pages, the examples and the built site). The examples use neutral names (`widgets`, `@acme/widgets`), and an example path may start in `packages/`, `apps/` or `projects/` as long as the repository has no workspace there.
- **The docs of a published package describe the version npm installs as `latest`.** The profile names the package (`package`); the deployment builds its docs from the commit that version was published from.
- **Every install command names that version** (`npm install --save-dev @acme/widgets@1.4.2`), in the pages, the examples, the landing page and the package's READMEs. Nobody types the number: the package's `version` script runs the docs app's `stamp-version` (`docs stamp`), which the release pull request runs once the manifest has the new version.
  - A new install command may be written without a version and stamped with `npm run -s version` in the package's folder.
  - `versionMentionsIn` fails on an install command that names another version, a range, a dist-tag or none, and on an `npx` run or a dependency of another version. The shell shows the version on every page, in `llms.txt` and in each page's Markdown (`contributionSuite` checks all three); what shows it elsewhere reads `RELEASE` of `virtual:docs-site`.
- **The built site is checked by the shell's suites**, those that drive a browser in a test file each ([README](README.md#usage)). The three that open every page are not in `npm test`, and no pull request's CI runs them: after a change to a page, or to the shell's look or layout, run `npm run test:every-page` in the docs app yourself, limited to the page by `DOCS_PAGES`. What they find on `main` keeps the docs from being released. Two runs share `dist/` and `.react-router/`: a `SourcesNotRecorded` or a `PagesNotGenerated` can come from a second run beside yours.

### One shape for every project

A reader who knows the docs of one project finds their way in the next: the same kind of page has the same title, address, place and parts. `sharedGuidesSuite`, part of `contributionSuite`, holds the titles, the addresses and the order of the shared pages and sections, and the parts of the command line page. A project adds its own pages between them, in sections named after a task. What no test sees is what each page has, in this order:

| Page                                                  | Parts                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Introduction                                          | What it does, one example with its output, "The words to know" (a table "Word, Meaning", then the link to the glossary), "What you need", "Where to go next" (cards)                                                     |
| Get started                                           | "At the end of this page …", what the reader needs, `<Steps>` with a `##` heading each from nothing to a first result, "If it does not work", "Next" (a list of links); the next steps of the set-up follow as own pages |
| A page of a feature, or of a few that belong together | What it is for, then for each feature: input, output, **Fix:** where it refuses something, options, limits; "If it does not work" where something can go wrong without a message                                         |
| The configuration                                     | What the file looks like, then a part a task                                                                                                                                                                             |
| Write your own …                                      | An example, its test, how to turn it on                                                                                                                                                                                  |
| The command line                                      | How to run a command, a table "Command, What it does", a table "Flag, Commands, What it does" with the link to the reference, a table "Code, Meaning"; then what is the project's own                                    |
| Troubleshooting                                       | "Messages", or a few groups "Messages about …" where there are many: a heading each with the message as printed, its meaning and the **Fix:**; then what else goes wrong                                                 |

**The Glossary page is generated** from the project's `GLOSSARY.md`, and every page links a term where it first uses it, so a guide links none by hand but the introduction. [The glossary's words](../../docs/agents/domain.md#the-glossarys-words) says which entries are published, and how.

- **A concept is explained where the reader first needs it**, and has no section of its own.
- **One look for the same thing.** What a command prints stands in a block titled "Output", a file in a block titled with its path, and options in a table "Option, What it does, Default", with "Key" for the keys of the configuration.
- **One example world**: the repository `acme` with the package `@acme/widgets`. A project that is no package, such as one that is an app, uses its own.
- **One set of words** for what the projects share: "Get started", "the configuration", "the command line", "exit code", "Node.js 26 or later". A project's own words come from its glossary.
- **The landing pages** have the same bands with the same titles: "Why use it", "See it work", "Install", then the ways through the docs, which end with "Troubleshooting" and "API reference". The first button is "Get started", and a link to a page has the page's title.

## The shell names no project

- The app reads a project only through the virtual module `virtual:docs-site` (`docsSitePlugin`), which exports the contribution, where its sub-site and the Storybook are served (`PROJECT`, `SITE_BASE`, `SITE_URL`, `STORYBOOK_BASE`, `STORYBOOK_URL`) and the release its pages describe (`RELEASE`, read by `coveredRelease` from the package the profile names, which also writes it into `project.json`); `docsSiteConfig` aliases the `docs-contribution-styles` import of `app.css` to the project's stylesheet. A static import of a project's file would put its name into the shell.
- `projectOf` derives a project's name from the location of its docs app. The fixture project's folder (`tests/fixtures/projects/fixture/apps/docs/`) has that shape for this reason.
- `DOCS_BASE_PATH` is read through `docsBasePath` of `src/app/vite/site-location.ts` alone (an effect the commands and the suites yield, which also asks the task runner; `environmentBasePath` runs it for a build configuration, when the factory is called and never when a module loads), and no source or test writes a repository name: the tests use the fixture base `/fixture-base/`.

## Traps

- **Gates run through the package scripts.** A bare `vp lint` stops with "needs the effecttsgo plugin"; `npm run lint` is `house-lint`.
- **A remark plugin changes the syntax tree in place.** fumadocs writes a page's Markdown from its source and knows an embedded example or card by its node, so a plugin that returns a copy (`{ ...node, children }`) splices the text at the wrong places with no error from the build. `markdownLosses` is the check a project's tests run for it. The shell's own is `remarkGlossaryLinks`.
- **React Router writes route typings** into `.react-router/types/` below a path made of the relative path to its `appDirectory`; with the app in the shell that path can land inside a project's `src/app/`, and React Router has no option to write them elsewhere. `removeLeakedTypings` removes them when a build ends and the root `.gitignore` hides them; a dev server leaves them until its next build, which is why a docs app's `tsconfig.json` excludes `src/app/**/+types`.
- **The record of a build's sources is read at the build's start** (`sourceRecordPlugin`, first in `docsSiteConfig`'s plugins). Read at the end, a page edited while the build ran would be recorded as built.

## Stories in the pages

- **The page hears that a story is drawn** from the message Storybook sends to the window round it (`storyRendered` on its channel), and shows the frame only then. So another page at that address never shows. After an update of Storybook, look at a docs page beside a built Storybook: `storySuite` stands in for its messages.
- **`checkEmbeddedStories` reads the prerendered pages**, not the MDX, so a story in an included file or on a landing page counts too. It runs at the build's end, before anything is laid out; a dev server checks nothing.
- **`inert` on the frame does half of it.** It keeps the reader's keys and presses out. A script inside may still take the focus, as a screen does that focuses its title, and a browser's own policy lets it for some seconds after a press on the page. So the Storybook's preview looks whether its frame is inert and then leaves the focus alone (`leaveFocusOutside` in `apps/storybook`, held by its `inert-frame.test.ts`).

## The focus ring

- `src/app/app.css` defines the one focus style of every page: a ring in the project's `--color-fd-ring`, outside what it marks by `--focus-offset`. A component writes no `focus-visible:outline-*` or `ring-*` of its own.
- What fills a box that clips takes the class `focus-inset`; a control whose edge says something else, as a tab's rule does, puts `data-focus-part` on the child that carries the ring.
- A component of fumadocs that clips its ring gets its rule in `app.css`, found by `keyboardFocusSuite`.
- The ring is for the keyboard alone: `PointerMark` marks the document after a press of a pointer, since `:focus-visible` also matches what a script focuses at that press, as the tabs do.

## Tables

- **A table goes by the width of its own box**, never of the window: beside the sidebar a tablet leaves it less than a wide phone does. `app.css` makes the box a container, so a rule for tables, a project's stylesheet included, asks `@container (width >= 40rem)`.
- **Below `40rem`** a table of three columns or more stands as a record per row: `app.css` stacks the cells, and `rehypeCellLabels` gives each the head of its column as its label, except the first and a column of sentences (`SENTENCE_HEADS`: add a head whose cells read without it).
- **Code breaks where a reader would break it, and so does a long name in a text**, such as the title of a page a link leads to: `rehypeTableBreaks` writes a `<wbr>` at each such place, and `app.css` hides the breaks a table has no need of (`name-break`, `number-break`, and `short-name-break` everywhere but on the narrowest phone). A value or a name that has no place to break makes its column as wide as itself, so a new kind of one gets its break there, never an `overflow-wrap`.
- **`phoneWidthSuite` fails on a table that is cut**, or whose code breaks inside a word, at the phones', a tablet's or a laptop's width. It measures a table with its letters set a little wider, since the same font is drawn some pixels wider on Linux than on macOS: a table that only just fits fails on both.

## Tests

The suites run against the fixture project and the fixture base, so they need no project's build. A test of the registry, of the site online or of a release commit reaches no live service: it answers from a stand-in on the loopback address. The suites of a built sub-site run in each project's own tests and need Chromium.

## Search engines

No page of the site may be listed by a search engine. `keepOutOfSearch` (`src/app/cli/no-index.ts`) writes the `noindex` into every `.html` file of the assembled deployment, and nowhere else is it written: a sub-site is built from the commit of its release, by the shell of that commit, so a tag in the shell's own head would be missing there. Add no `robots.txt`, which would keep crawlers from reading it, and no sitemap.

## The typeface

Every page is set in Schibsted Grotesk (SIL Open Font License 1.1), self-hosted from [`@microeinhundert/site-look`](../../packages/site-look/README.md).

## Releasing the site

The site is a release-kit Project rooted here ([`release.config.ts`](release.config.ts)): one Pages target with `includeDependents` (every project's docs app feeds it), `bundles` (the other parts of the site and the workspaces they are built from, which `tests/files/release-bundles.test.ts` holds to be complete) and `follows` (the packages the docs document), one `prod` lane without approval, verified by `ci.yml`. Its thin workflow is `.github/workflows/docs.yml`.

- **Versions.** A change to the shell, to a project's docs app or to a bundled workspace, its tests aside, adds the changeset [Releases](../../docs/conventions/releases.md) asks for, naming `@microeinhundert/docs`. A release of a package the site follows starts a release of the site by itself.
- **The build.** The release runs the `site` script with `PAGES_BASE_PATH` set: it builds every project's docs app with that path as `DOCS_BASE_PATH` and every shared app that has a build, rebuilds each package's docs from the commit npm's `latest` was published from (`released`, [README](README.md#the-released-version)), then assembles them into `dist/site`, which release-kit packs into the tarball on the version's GitHub Release.
- **The released version.** The deployed docs of a package describe npm's `latest`, never `main`: `released` asks the registry, builds that commit in a git worktree (`builtAtCommit`, one per commit), leaves out a package with no release and stops where the registry cannot tell. A new documented package goes into `follows`, or its release will not release the site; `docs-drift.yml` fails each day the site online describes another version than npm's `latest`.
- **Once, by a repository admin.** Settings → Pages → Build and deployment → Source set to GitHub Actions, and `release-kit setup --config apps/docs/release.config.ts` for the lane's environment.
