# @microeinhundert/docs

This app is the docs shell. It uses [fumadocs](https://fumadocs.dev) on React Router and Vite, and prerenders static HTML with a static search index. The app is private.

- It contains what is the same for the docs of every project: routing, layout, search, page metadata, the files for coding agents, and the checks of a built site.
- Its assembler joins the sub-sites of the projects and the other parts of the site for GitHub Pages.

The shell names no project. It finds the docs of a project by the folder `projects/<project>/apps/docs/`.

## Usage

To add docs to a project, add a private workspace at `projects/<project>/apps/docs/` that depends on `@microeinhundert/docs`. The shell then serves it at `/<project>/`, and you change nothing in the shell. The workspace contains:

| File                                    | Content                                                                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content/docs/`                         | The MDX pages, with one `meta.json` in each folder for the sidebar.                                                                                                                  |
| `src/app/contribution.ts`               | The default export, the `DocsContribution` of the project: its profile (with `package`, if the docs document an npm package), pages, MDX components, landing page and social card.   |
| A module with the `defineDocs` call     | `defineDocs` with a literal `dir: 'content/docs'` and `async: true`. fumadocs-mdx reads both from the source text and rejects a spread.                                              |
| `src/app/contribution.css`              | The look of the project: its colours (`@theme`), the styles of its own components, and an `@source` for the folders that Tailwind must scan.                                         |
| `vite.config.ts`                        | `defineConfig(({ mode }) => docsContributionConfig({ directory: import.meta.dirname, exemptions, mode, profile }))`.                                                                 |
| `react-router.config.ts`                | `docsRouterConfig({ directory: import.meta.dirname, profile })`.                                                                                                                     |
| `src/app/virtual.d.ts`, `tsconfig.json` | `/// <reference types="@microeinhundert/docs/virtual-docs-site" />`, and a `tsconfig.json` that excludes `src/app/**/+types`.                                                        |
| `package.json`, `turbo.json`            | A `build` script that generates the pages of the project (if any) and runs `react-router build`. The turbo tasks `build`, `test` and `test:coverage` list `DOCS_BASE_PATH` in `env`. |

**Tests.** Register the suites of `@microeinhundert/docs/testing` in the tests of the project:

- Put `contributionSuite` in one file. Put each suite that drives a browser in its own file, because a runner spreads files.
- `accessibilitySuite`, `phoneWidthSuite` and `copyMarkdownSuite` open every page, which takes minutes. Name their files `*.every-page.test.ts` and add the script `test:every-page`: `vp test run --config every-page.config.ts`. That file holds `defineConfig(everyPageConfig({ directory: import.meta.dirname, profile }))`. `npm test` leaves these files out. CI runs them on `main` only, and only for a site whose built pages are not the same as when they last passed.
- The suites test the project's `dist/pages`. Let the scripts `pretest`, `pretest:coverage` and `pretest:every-page` of the project run `docs build-if-stale`. `npx vp test` alone does not build.
- The suites need Chromium. Install it once: `npx playwright install --only-shell chromium`.
- To open only the pages whose path contains a text, set `DOCS_PAGES`: `DOCS_PAGES=getting-started npm run test:every-page`.

**Releases.** A change to the docs app of a project is released with the site. Add a changeset that names `@microeinhundert/docs`. If nothing on the site changes, add an empty changeset. Without one, the release check refuses the pull request.

### The Glossary page

The shell writes a Glossary page from the `GLOSSARY.md` of the project, and every page links a word where it first uses it. A project turns the page on in three steps:

1. In `src/app/generate-pages.ts`, run `generatedPagesMain` before each build. It writes `content/docs/(guides)/glossary.mdx`. Add that file to `.gitignore`.
2. Name `glossary` in `content/docs/(guides)/meta.json`, immediately before `troubleshooting`.
3. In `turbo.json`, list `$TURBO_ROOT$/projects/<project>/GLOSSARY.md` in the `inputs` of `build`, `test` and `test:coverage`.

The page has the first paragraph of each entry in the section "Language". Two lines in an entry change this. Write one of them immediately after the line `_Avoid_`:

```md
**Drift**:
A lane whose current release differs from its intended release.
_Avoid_: Mismatch
_In the docs_: left out
```

- **`_In the docs_: left out`** keeps the word off the page.
- **`_In the docs_: with a capital`** links the word only where it has a capital letter inside a sentence.

### Block Markdown inside a component

A component can contain block Markdown: a list, a heading, a block quote, a code block or a table. Then leave a blank line after its opening tag and before its closing tag. Do the same for a lowercase HTML element such as `<details>`:

```mdx
<Callout title="Before you start">

- First item.
- Second item.

</Callout>
```

Without the blank lines, `vp fmt` (oxfmt) joins the block into the line of the tag, and the page shows one long line. A list immediately before the closing tag takes the tag into its last item. The `component-blocks` check of the repository fails on both.

### A story in a page

Every page can show a live story of the repository's [Storybook](../storybook/README.md):

```mdx
<Story id="acme-app-screens-settings--open" title="The settings, with the theme chosen" width={960} height={600}>
  The settings. Your choice holds from the next start.
</Story>
```

- **`id`** is the end of the address of the story in the Storybook (`?path=/story/<id>`). If no workspace has that story, the build fails.
- **`title`** says what the story shows, for a reader who does not see it. The line inside is the caption. You can leave it out.
- **`width` and `height`** are the size of the window for the story, in pixels. The page then scales the story to the width of the column. Use the smallest window that the story supports, so that its text stays large on a phone.

A story on a page is only a picture. It takes no focus, no click and no scrolling. The link below it opens the Storybook, where a reader can try it. Use a story only if the page is about what it shows, because the first one loads about 60 files (600 kB).

List the files of the stories in the `inputs` of `build` in the `turbo.json` of the docs app: `<app>/.storybook/**` and `<app>/src/**/*.stories.tsx`, from `$TURBO_ROOT$`. Without them, a cached build hides that a story was removed.

## Reference

- **The base path.** GitHub Pages serves the site of a repository below its name. Thus every URL starts with a base path that only the deployment knows. `DOCS_BASE_PATH` is that value. The default is `/`. The `site` script reads it as `PAGES_BASE_PATH` and passes it to the builds.
- **For coding agents**, every sub-site has `llms.txt`, `llms-full.txt` and the Markdown of each page at `markdown/<page URL>.md`. No page links to an outside AI tool.
- **The assembler**, `npm run -s assemble --prefix apps/docs -- <out>`, writes the deployment into `<out>`. **It replaces that folder.** It skips a project without built pages. If no project has built pages, it fails.

### The released version

The docs of a package describe the version that npm's `latest` names. The `package` of the profile names the package. A page reads the version as `RELEASE` (`{ package, version }`) from `virtual:docs-site`. For a project without a package it is `undefined`.

- **Deployment.** The `site` script runs `docs released` before it assembles. This command asks the registry (`npm_config_registry`) for `latest` and its commit, and builds the docs from that commit.
- **Where it shows.** Every page shows the version beside the project's name (`v1.4.2`). `llms.txt` and the Markdown of each page name it with the package.
- **The link to npm.** Every page links to the package on npmjs.com, beside the link to GitHub. A project without a package has no such link, and neither has a package before its first release.
- **Before the first release.** While the manifest has `0.0.0`, the pages show "Unreleased" and say that the install commands do not work yet. Only a build from a checkout shows this.
- **No release.** A package is left out of the site if it has no `latest`, or if its `latest` is a prerelease. A staged version is not `latest` until it is approved.
- **No answer.** If the registry does not answer, or records no commit, the deployment stops and names the package.
- **Drift.** `npm run -s docs-drift --prefix apps/docs` compares the site online with npm. It fails and names each sub-site that describes another version. The workflow `docs-drift.yml` runs it each day.
- **Install commands** name the version exactly. The `version` script of the package writes it into the files and folders that the docs app's `stamp-version` script lists:

  ```sh
  docs stamp @acme/widgets content examples src
  ```

  Write the command without a version, and the script adds it. `versionMentionsIn(profile, paths)` of `@microeinhundert/docs/testing` reports each install command that names no version or another one.

### Search engines

No search engine may list a page of the site. The assembler writes `<meta name="robots" content="noindex">` into every `.html` file that it deploys, and it fails if a page has no `<head>`. A build adds nothing for this. A search engine can still list the other files, such as `llms.txt`, because GitHub Pages sets no header for them.

### Another part of the site

A shared app (`apps/<app>`) can be a part of the site if its pages belong to every project. Add a `site-part.json` to its folder:

```json
{ "path": "catalogue", "title": "Catalogue", "description": "What the first page says of it." }
```

The `build` script of the app writes two things:

- the pages in `dist/pages/`, with relative links, because the app does not know the base path;
- `dist/sources.json`, with `folders` (the folders that the pages were built from, relative to the repository root) and `hashes` (the result of `hashSources` of `@microeinhundert/effect-kit` for them).

The assembler stops if:

- the pages are missing;
- a source file changed after the build;
- a project or another part already uses the path.

## Limits

- The suites test the site at the default base path, not at the base path of the deployment.
- `commandLinePage` shows the negated form of a flag only if the flag is on by default in every run. It shows none for a flag without a default, or for one that the environment or a prompt can decide. Name the negated form in the description if it is important. The page can show a mapped boolean flag (`Flag.map`, `orElse`) incorrectly.
- `commandLineProblems` reads a command line on a page as `effect/cli` does. The reference lists no aliases, hidden flags or hidden commands, so it reports a page that uses one. It does not find an unknown short flag, a missing value, or an error after a `|` in round brackets (`(--a | --b)`).

## Development

```sh
npx turbo run lint typecheck test --filter=@microeinhundert/docs
```

Run the gates through the package scripts, not with the bare tools. The suites of the shell test a fixture project, so they need no build of a real project. Contributors read [`AGENTS.md`](AGENTS.md).
