# @microeinhundert/docs

The docs shell: [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index. It holds what is the same for every project's docs (routing, layout, search, page metadata, the files for coding agents, and the checks of a built site) and the assembler that serves the projects' sub-sites, and the other parts of the site, together on GitHub Pages. It is private and names no project: a project contributes its docs from `projects/<project>/apps/docs/`, and the shell finds them by that folder.

## Usage

A project adds a private workspace at `projects/<project>/apps/docs/` that depends on `@microeinhundert/docs`; the shell serves it at `/<project>/` with no change to the shell. The project's name is its folder below `projects/`, never written. The workspace holds:

| File                                    | What it holds                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content/docs/`                         | The MDX pages, with a `meta.json` per folder for the sidebar.                                                                                                                                                                  |
| `src/app/contribution.ts`               | The default export, the project's `DocsContribution`: its profile (with `package`, the npm package the docs document, if any), its pages, MDX components, landing page and social card.                                        |
| A module with the `defineDocs` call     | `defineDocs` with a literal `dir: 'content/docs'` and `async: true` (fumadocs-mdx reads both from the source text and rejects a spread), its `mdxOptions` from `docsMdxOptions` and its `postprocess` from `DOCS_POSTPROCESS`. |
| `src/app/contribution.css`              | The project's look: its colours (`@theme`), the styles of its own components and an `@source` for the folders Tailwind should scan.                                                                                            |
| `vite.config.ts`                        | `defineConfig(({ mode }) => docsContributionConfig({ directory: import.meta.dirname, exemptions, mode, profile }))`, with only the lint exemptions that are the project's own.                                                 |
| `react-router.config.ts`                | `docsRouterConfig({ directory: import.meta.dirname, profile })`.                                                                                                                                                               |
| `src/app/virtual.d.ts`, `tsconfig.json` | `/// <reference types="@microeinhundert/docs/virtual-docs-site" />`, and a `tsconfig.json` that excludes `src/app/**/+types`, where a dev server leaves React Router's route typings.                                          |
| `package.json`, `turbo.json`            | A `build` script that generates the project's pages (if any) and runs `react-router build`; the turbo tasks `build`, `test` and `test:coverage` list `DOCS_BASE_PATH` in `env`.                                                |

One test file of the project registers the shell's checks of a contribution:

```ts
import { contributionSuite } from '@microeinhundert/docs/testing';

contributionSuite({ expectedUrls, minimumPages }); // at least `minimumPages` pages
```

The suites that drive a browser take most of the run, so each gets a test file of its own, which lets a runner spread them:

- `accessibilitySuite()` runs axe on every built page, and on the page for an address without one.
- `copyMarkdownSuite()` clicks "Copy Markdown" on every docs page and compares what it copied.
- `phoneWidthSuite()` fails on a page wider than a phone, on a table that is cut, or whose code breaks inside a word, at a phone's, a tablet's or a laptop's width, and on a name in the landing page's code that breaks on a phone though a line holds it: set such code with `CodeText` (`@microeinhundert/docs/ui`).
- `storySuite(docsPath)` opens a docs page whose first story stands well below its start, with a Storybook beside the site, without one and without JavaScript, and fails where the story loads too early, moves the page, stops the tab key or leaves its place empty.
- `keyboardFocusSuite(docsPath)` goes with the tab key through the landing page and the one docs page it is given (`'docs/getting-started'`), a page with tabs of code and links, and fails on a stop the site's focus ring does not mark.
- `searchSuite({ leadsTo, result, words })` opens the search by its shortcut, types the words and follows the result with that text to its address below the sub-site (`'docs/baseline'`).

They run against the project's `dist/pages`, so the project's `pretest` and `pretest:coverage` scripts run `node ../../../../apps/docs/src/app/build-if-stale.ts`, which writes the generated pages and builds the site where it is missing or older than what it is built from, and leaves a current one alone. A run of `npx vp test` alone does not build: the suites then fail with the command that does. They need Chromium (`npx playwright install --only-shell chromium`, once). `DOCS_PAGES` limits the first three to the pages whose path holds one of its comma-separated entries (`DOCS_PAGES=getting-started npx vp test run <file>`), so a change to one page checks that page alone, in seconds instead of minutes; a filter that matches no page fails, and the suites then no longer require every page of the docs source to be built.

### Block Markdown inside a component

Leave a blank line after a component's opening tag and before its closing tag, and those of a lowercase HTML element such as `<details>`, when it holds block Markdown (a list, a heading, a block quote, a code block or a table):

```mdx
<Callout title="Before you start">

- First item.
- Second item.

</Callout>
```

Without the blank lines, `vp fmt` (oxfmt) joins the block into the tag's line (`<Callout title="Before you start">- First item. - Second item.</Callout>`), and the page renders one run-on line; a list directly before the closing tag takes the tag into its last item. The repository's `component-blocks` check (`@microeinhundert/repository-checks`, run by `npm run workspace:check`) fails on block Markdown directly after an opening tag or directly before a closing tag.

### A story in a page

Every page can show a story of the repository's [Storybook](../storybook/README.md), live:

```mdx
<Story id="acme-app-screens-settings--open" title="The settings, with the theme chosen" width={960} height={600}>
  The settings. Your choice holds from the next start.
</Story>
```

- **`id`** is the end of the story's address in the Storybook (`?path=/story/<id>`). The build fails for one no workspace has, and names the stories of the same part. It asks the stories' own files, so no Storybook has to be built.
- **`title`** says what is to be seen, for a reader who does not see it. The line inside is the caption and may be left out.
- **`width` and `height`** are the window the story is drawn in, in pixels. It is then made as wide as the column, as a picture is, so take the smallest window the story is made for: its words stay largest on a phone.

A story is a picture to look at. It takes no focus, no click and no scrolling, and the link below it leads to the Storybook, where it can be tried. It loads when the reader is about to reach it, in a place kept from the start, and has the page's light or dark where its stylesheet knows both. Until then its place says what belongs there. It stays so without JavaScript and without a Storybook beside the site, as in `npm run dev`.

Show a story only where the page is about what it shows: the first loads some 60 files, some 600 kB as sent, and the next takes most of them from the browser's cache.

The docs app's `turbo.json` lists the files of the stories (`<app>/.storybook/**` and `<app>/src/**/*.stories.tsx`, from `$TURBO_ROOT$`) in the `inputs` of its `build`, or a cached build would hide that a story is gone.

A change to a project's docs app is released with the site: it adds a changeset naming `@microeinhundert/docs` (an empty one where nothing on the site changes), or the repository's release check refuses the pull request.

## Reference

### What a build writes

A project's build prerenders the landing page, one page per MDX file of `content/docs/` and the Markdown of each, into `dist/pages/`, with `404.html` and a `dist/project.json` (project, title, description, and `release`, the package and version the pages describe, for a profile that names a package) beside it. A docs URL that names no page fails the build. Search is per project: the search dialog downloads the prerendered index once and searches in the browser.

Every sub-site also gets:

- per page, its description, Open Graph and card tags and canonical URL, and one social card for the whole sub-site, `social-card.png` (1200 by 630), rasterized from the contribution's SVG in the fonts of the machine that builds it;
- for coding agents, `llms.txt` (the index of its pages), `llms-full.txt` (every page in one file) and each page's Markdown at `markdown/<page URL>.md`, with embedded examples written out;
- a "Copy Markdown" button on every docs page, and no link to an outside AI tool, which the links suite checks.

### The base path

GitHub Pages serves a repository's site below its name, so every URL starts with a base path only the deployment knows. `DOCS_BASE_PATH` is that value, `/` when unset; a project's sub-site is served at `<base><project>/`. The `site` script reads the base path as `PAGES_BASE_PATH` and passes it to the builds.

### The assembler

```sh
npm run -s assemble --prefix apps/docs -- <out>
```

assembles the deployment into `<out>` (an absolute path, or relative to this folder; replaced if it exists). It copies each built sub-site to `<out>/<project>/`, skipping a project without a docs app or without built pages, and each other part of the site to its path, and writes the page at `/` that lists them, the root `llms.txt`, `404.html` and `releases.json`, the package and version each sub-site describes. An entry of that page shows the version of its project's `project.json`, or "No npm release" where it names none, and leads to the sub-site from anywhere on it. It fails when no project has built docs, when a part is not ready, and when a page has no `<head>`.

### Search engines

Nothing of the site is to be found through a search engine. The assembler writes `<meta name="robots" content="noindex">` into the head of every `.html` file it deploys: its own pages, every page of a sub-site, also of one built from the commit of an older release, and the Storybook with its frame. So a build needs to know nothing of it, and there is no `robots.txt` and no sitemap: a crawler has to read a page to learn that it must not list it.

### The released version

The docs of a package describe the version an install gets: the one npm's `latest` names.

- **One source.** A project names its package in its profile (`package`). The version its docs cover is that package's manifest version at the commit they are built from. A page reads it from `virtual:docs-site` as `RELEASE` (`{ package, version }`, `undefined` for a project without a package), and the build writes it into `project.json`.
- **Where it shows.** Every page, the landing page included, has the version beside the project's name in the navigation bar (`v1.4.2`). `llms.txt` and the Markdown of each page name it with the package. A project without a package shows none.
- **The link to npm.** Every page links the package's page on npmjs.com beside the GitHub link. A package before its first release and a project without a package have none.
- **Before the first release.** A package whose manifest still has `0.0.0` reads "Unreleased" there. Its docs pages say that its install commands do not work yet, and the landing page says so in place of the command. Only a build from a checkout shows this, since the deployment leaves such a package out.
- **The deployment.** Before it assembles, the `site` script runs `node src/app/cli.ts released`. For each package it asks the registry (`npm_config_registry`, npmjs.com by default) which version `latest` names and which commit it was published from, builds that commit's docs in a git worktree under the deployment's base path, and serves them in place of the ones built from `main`. Where `latest` was published from the commit being deployed, the build of `main` stays.
- **No release.** A package with no `latest`, or whose `latest` is a prerelease, is left out of the deployment. A version that is staged and not yet approved is not `latest`, so the docs wait for its approval.
- **No answer.** Where the registry cannot be reached, or records no commit for `latest`, the deployment stops and names the package, so the site never shows a version nobody checked.
- **A new release.** The site `follows` every documented package (`release.config.ts`), so a release of one releases the site, which builds its docs from the new commit.
- **Drift.** `npm run -s docs-drift --prefix apps/docs` compares the `releases.json` of the site online (`--site`, the Pages address by default) with npm's `latest`, and fails naming each sub-site that describes another version. The workflow `docs-drift.yml` runs it every day.
- **Install commands.** Every install command of the package names the covered version exactly. The package's `version` script, which the release pull request runs once the manifest has the new version, runs the docs app's `stamp-version` script:

  ```sh
  node ../../../../apps/docs/src/app/cli.ts stamp @acme/widgets content examples src ../../packages/widgets/README.md
  ```

  It rewrites each `npm install`, `npm i`, `pnpm add`, `yarn add` or `bun add` of the package in those files and folders to `@acme/widgets@<version>`, whatever it named before, so a page can be written without the number. `versionMentionsIn(profile, paths)` holds the same files to it (below).

### Another part of the site

A shared app (`apps/<app>`) whose pages belong to every project becomes a part of the site with a `site-part.json` in its folder:

```json
{ "path": "catalogue", "title": "Catalogue", "description": "What the first page says of it." }
```

Its `build` script writes the pages to `dist/pages/`, with relative links, since it is not told the base path, and `dist/sources.json` beside them: `folders`, the folders it was built from by their path from the repository's root, and `hashes`, what `hashSources` of `@microeinhundert/effect-kit` says of them. The assembler serves the pages at `<base><path>/` and lists them under "Across the projects". It stops where they are missing, where a file they were built from has changed since, and where the path is taken: by a project of that name, with docs or without, or by another part. So a project cannot take the name of a part.

### Entries

| Entry                   | Reason                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.`                     | What a contribution's pages (bundled for the browser) import: the `DocsContribution` types, the route and card constants and `markFavicon`.                                                                                                                                                                                   |
| `./generators`          | Bundle size and server versus client: the build-time Node helpers a contribution's page generators and tests use (Markdown, JSON Schema and command-line references), with the code highlighter's list of languages.                                                                                                          |
| `./reference-generator` | Server versus client: `referenceGenerator`, which runs a package's built command line with Node's processes, kept apart from `./generators`, whose helpers a contribution's pages also bundle for the browser.                                                                                                                |
| `./mdx`                 | Bundled by the build: the MDX options a contribution's `defineDocs` module passes, kept apart from `./vite`, whose Vite plugins load native binaries the bundler cannot read.                                                                                                                                                 |
| `./vite`                | Loaded by tools: the configurations a contribution's `vite.config.ts` and `react-router.config.ts` call.                                                                                                                                                                                                                      |
| `./ui`                  | Server versus client: the React components a contribution's own components build on (`CodeText`), kept apart from `.`, which Node loads for a contribution's profile and cannot read JSX in.                                                                                                                                  |
| `./virtual-docs-site`   | Loaded by TypeScript: the declaration of the `virtual:docs-site` module, referenced from a contribution's `src/app/virtual.d.ts`.                                                                                                                                                                                             |
| `./testing`             | Loaded by the contributions' tests: the suites, the built-site helpers, the readers of a contribution's written pages (`contentPages`, `pagesWithReadme`, `guideText`), the printed-reference layer and the loaders of the resource routes (`llmsFullLoader` and the like, one name each since every route exports `loader`). |

### Helpers for a contribution

| Export                                                                                                  | What it gives                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markFavicon` (`.`)                                                                                     | The SVG favicon of a project's mark, from its strokes in a 24 by 24 box, their width, the accent and a lighter accent for dark browser chrome.                                                                                                                                                                                      |
| `CodeText` (`./ui`)                                                                                     | A line of code of the landing page, a command or what one prints, that wraps at its spaces, after a slash where a word is wider than the line, and inside a name only where the name alone is wider than the line. What is copied is the line as it is.                                                                             |
| `keywordsOf`, `resolve`, `propertiesOf`, `typeText` and the rest of `schema-reference` (`./generators`) | Reading a JSON Schema for a reference page: its keywords, `$ref` resolution, alternatives, properties, record values and items, and a type or value in TypeScript's words.                                                                                                                                                          |
| `configurationKeyProblems(schema, text)` (`./generators`)                                               | For a project's tests: each key path in a hand-written page that the Schema does not have.                                                                                                                                                                                                                                          |
| `decodeCommandLineReference`, `commandLinePage`, `commandLineProblems`, `flagForms` (`./generators`)    | A command-line reference page from the commands an `effect/cli` tool prints as JSON (a flag that is on by default is shown with the form that turns it off), and for a project's tests each command or flag a page shows that the tool lacks, and the forms a flag is written in (its negated one too, which the JSON names).       |
| `internalMentionsIn(publishedPackage, folders)` (`./testing`)                                           | For the docs of a published package, which people outside the monorepo read: one problem per other workspace of the repository, or real path into it (an example path no workspace has, such as `packages/ui`, is no mention), that the pages, examples or built site name.                                                         |
| `versionMentionsIn(profile, paths)` (`./testing`)                                                       | For the docs of a published package, in the files and folders given: one problem per install command of the package that does not name exactly the version the docs cover (none, a range or a dist-tag included), and per `npx` run or dependency that names another version. A dist-tag passes outside an install command.         |
| `builtSiteOf(app)` (`./testing`)                                                                        | The built site of a docs app, failing with the build command to run when there is none or it has no index page, or when a file of the app's `content/`, `examples/` or `src/`, or of the shell's `src/`, is not the one it was built from. A change to a configuration file of either, or to an installed package, it does not see. |

## Limits

- A remark plugin of a contribution must change the syntax tree in place. fumadocs writes a page's Markdown for agents from its source by node identity, so a plugin that returns a copy of a node garbles that Markdown without failing the build.
- Only an HTML file can say that it is not to be listed. GitHub Pages sets no header for the others (`llms.txt`, the Markdown of the pages, `releases.json`), so a search engine that is led to one may list it.
- The pages are React. A project's rule of plain `.ts` Effect UI views does not reach its docs app.
- The built-site suites run at the default base path, not under the deployment's.
- `commandLinePage` shows a flag's negated form only where the flag is on in every run that leaves it out:
  - A flag with no default, or one the environment, a prompt or an effect may decide, shows none, so its description must name the negated form where it matters. Nor does the page say that a flag without a negated form is on.
  - The default is read as the flag's own value, so a boolean flag that is mapped (`Flag.map`) or is one of an `orElse` may be shown wrongly.
- `commandLineProblems` reads the command line a page writes as `effect/cli` does, with these exceptions:
  - The reference lists no command aliases and no hidden flags or commands, so a page that writes one is told the tool lacks it. Nor does it mark a boolean flag that shows a value name and has no negated form, so the word after such a flag is read as its value.
  - A command's own flag with the name of a global one, or of one a command further up shares, is always read as the command's own, where `effect/cli` may take the other.
  - An unknown short flag (`-z`), a missing value, an unknown command with a digit or a capital in its name, and what follows a `|` between round brackets (`(--a | --b)`) go unnoticed.
  - A hidden flag of a command with the name of one shared from two or more levels up gives that shared flag's entry in the reference its own negated form, default and `required`.
  - A flag that a command and its subcommand each declare alike counts as shared, so the check accepts it before the subcommand too.

## Development

```sh
npx turbo run lint typecheck test --filter=@microeinhundert/docs
```

Run the gates through the package scripts, not the bare tools. The shell's suites run against a fixture project, so they need no project's build. Contributors read [`AGENTS.md`](AGENTS.md).
