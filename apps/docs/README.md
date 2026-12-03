# @microeinhundert/docs

The docs shell: [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index. It holds everything that is the same for every project's docs (routing, layout, search, Markdown copies, `llms.txt`, the sitemap, page metadata, social cards, and the link, accessibility, phone-width and copy-Markdown checks) and the assembler that serves the projects' sub-sites together on GitHub Pages. It names no project: each project contributes its own docs from `projects/<project>/apps/docs/`, and the shell finds them by that folder convention.

## How a project adds its docs

A project adds a workspace at `projects/<project>/apps/docs/` (tag `artifact`, private) that depends on `@microeinhundert/docs`, and the shell serves it at `/<project>/` with no change to the shell. Its folder holds:

| File                                             | What it holds                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/docs/`                                  | The MDX pages, with a `meta.json` per folder for the sidebar.                                                                                                                                                                                                                            |
| `src/app/contribution.ts`                        | The default export: the project's `DocsContribution` (`src/shared/model/contribution.ts`): its profile, its pages (`docs`), MDX components, landing page and social card.                                                                                                                |
| `src/shared/lib/docs-collection.ts` (any module) | The `defineDocs` call with a **literal** `dir: 'content/docs'` and `async: true`, since fumadocs-mdx reads both from the source text; its `mdxOptions` come from `docsMdxOptions` and its `postprocess` from `DOCS_POSTPROCESS` (`src/app/vite/mdx-options.ts`), which cannot be spread. |
| `src/app/contribution.css`                       | The project's look: its colours (`@theme`) and the styles of its own components, with an `@source` for the folders whose class names Tailwind should scan. The shell's `app.css` imports it.                                                                                             |
| `vite.config.ts`                                 | `defineConfig({ ...docsSiteConfig({ directory: import.meta.dirname }), lint, test })` (`src/app/vite/vite-site.ts`).                                                                                                                                                                     |
| `react-router.config.ts`                         | `docsRouterConfig({ directory: import.meta.dirname, profile })` (`src/app/vite/react-router-site.ts`), whose `appDirectory` is the shell's `src/app/`.                                                                                                                                   |
| `src/app/virtual.d.ts`, `tsconfig.json`          | A `/// <reference types="@microeinhundert/docs/app/virtual-docs-site.d.ts" />` that types the shell's source, which a `tsconfig.json` that `exclude`s `src/app/**/+types` keeps clear of the route typings a dev server writes (see below).                                              |
| `package.json` scripts, `turbo.json`             | `build` generates the project's pages (if any) and runs `react-router build`; its turbo `build`, `test` and `test:coverage` list `DOCS_BASE_PATH` in `env`.                                                                                                                              |

`docsSiteConfig` aliases the shell's `app.css` import of `docs-contribution-styles` to the project's stylesheet and adds a Vite plugin (`docsSitePlugin`) that serves one virtual module, `virtual:docs-site`, which exports the project's contribution and where its sub-site is served (`PROJECT`, `SITE_BASE`, `SITE_URL`). The shell's app reads the project through that module, never by a static import, so its source names no project. The project's name is its folder below `projects/`, derived from the location of the docs app (`projectOf`), never written.

The generic checks of the built sub-site are suites a project's own test files run against its `dist/pages`: a file of the project's `tests/` calls `builtSiteSuite()`, `findableSuite()`, `accessibilitySuite()`, `linksSuite()`, `phoneWidthSuite()` or `copyMarkdownSuite()` of `@microeinhundert/docs/tests/suites/*.ts`. Every page the project's docs source lists must be built. What is specific to the project (its landing page's links, its pages' content, assertions against its code) stays in the project's own tests.

## The base path is one configuration value

GitHub Pages serves a repository's site below its name, so every URL starts with a base path that only the deployment knows. `DOCS_BASE_PATH` (`src/app/vite/site-location.ts`, the one module that reads it, `/` when unset) is that value: the workflow reads it from the Pages configuration (`actions/configure-pages`) and passes it to the build, and turbo lists it in the `env` of the tasks that read it. A project's sub-site is served below it, at `<base><project>/`: that path is React Router's `basename` and Vite's `base`, so links, scripts, stylesheets and the search index's address start with it. Nothing in the shell's source or tests writes a repository name; its tests use the fixture base `/fixture-base/`.

## Every page is prerendered, and search runs in the browser

A project's build turns server rendering off and prerenders what `prerenderPaths` (`src/app/vite/prerender-paths.ts`) lists: the routes without parameters of `src/app/routes.ts` (the landing page, the search index, the sitemap, the social card and the files for agents), one docs page per MDX file of `content/docs/`, and the Markdown of each. Each page is written as HTML, with the `.data` file a navigation in the browser loads in its place. React Router writes the pages below a folder named after the base path and the project (`dist/client/<base>/<project>/`); when the build ends, `layOutForPages` (`src/app/vite/pages-layout.ts`) copies them to the top of `dist/pages/`, with the assets beside them and the fallback page as `404.html`, and leaves out the `.data` files React Router writes beside the files of the resource routes. The build also writes `dist/project.json` (`ProjectMetadata`: project, title, description) beside `dist/pages/`, which the assembler lists the project by.

The search index route (`src/app/http/search-index.ts`) is prerendered to the file `api/search`, which the search dialog (`src/shared/ui/search-dialog.tsx`) downloads once and searches in the browser, so search is per project. A docs URL that names no page fails its prerender, and so the build (`docsPageData`, `src/pages/docs/docs-page/docs-page-queries.ts`).

## Files for search engines and coding agents

Every page's head carries its description, Open Graph and card tags and its canonical URL (`pageMeta`, `src/shared/model/page-meta.ts`), and the build writes the project's `sitemap.xml`. Link previews of every page show one social card, `social-card.png` (1200 by 630): the contribution gives its SVG, which the build rasterizes with sharp (`src/app/http/social-card.ts`), since few previews read SVG; its text is set in the fonts of the machine that builds it. For coding agents each sub-site has `llms.txt`, the index of its pages, `llms-full.txt`, every page in one file, and each page's Markdown at `markdown/<page URL>.md` (`src/app/http/`), from fumadocs' `llms()` and the Markdown fumadocs-mdx keeps of each page (`postprocess.includeProcessedMarkdown`), its embedded examples written out. Every docs page offers fumadocs' "Copy Markdown" button beside the title, and no "Open in…" menu: the site links no outside AI tool, which the links suite checks in every page's HTML and scripts.

**A remark plugin changes the syntax tree in place, never by copying a node.** fumadocs writes that Markdown from the page's source and knows what an embedded example or card stands for by its node, so a plugin that returns a copy of a node (`{ ...node, children }`) splices the page's text at the wrong places, with no error from the build. A project's tests should fail when any page's Markdown loses a heading, paragraph, list, table or code block of its source, or leaves an `<include>` unexpanded (`markdownLosses`, `src/shared/model/processed-markdown.ts`).

## The assembler

`npm run -s assemble --prefix apps/docs -- <out>` (`src/app/cli.ts`, `src/app/cli/assemble.ts`) assembles the deployment into `<out>` (an absolute path, or relative to this folder, replaced if it exists): it finds the docs apps by the folder convention `projects/*/apps/docs` from the workspace root, skips a project without one or whose `dist/pages` is missing, copies each built sub-site to `<out>/<project>/`, and writes beside them the page at `/` that lists the documented projects (from each project's `dist/project.json`), the root `llms.txt` that indexes them, a sitemap index of their sitemaps and `404.html`, with the typeface those pages are set in copied to `fonts/`. Pages answers a path with no file with the root's `404.html`. It fails when no project has built docs.

## One typeface, self-hosted

Every page is set in Schibsted Grotesk, a variable font under the SIL Open Font License 1.1, whose files and license live in `src/app/fonts/` (one file per Unicode subset, each serving every weight). The shell's `app.css` declares it as Tailwind's `--font-sans`, so a project's pages use it with no change of their own; the assembler copies the same folder to the deployment's `fonts/` for the root pages (`src/app/cli/root.css`, their stylesheet, which `rootStylesheet` of `src/app/cli/root-style.ts` reads when it writes them and fills in the base path of its font URLs). The root page and a project's landing page share one look, an editorial index: a large title and lead, then the entries between hairline rules.

## Deploying to GitHub Pages

`.github/workflows/docs.yml` builds, tests, lints, type-checks and format-checks the shell and every package that depends on it (`npx turbo run build test lint typecheck fmt:check --filter=...@microeinhundert/docs`, `...` before the name selecting dependents) on a push to `main` that changes the shell, a project or a shared package, assembles the sub-sites and deploys them with the Pages actions; a pull request runs nothing. It reads the base path from `actions/configure-pages` and names no project. Before it first deploys, a repository admin sets **Settings → Pages → Build and deployment → Source** to **GitHub Actions**; the workflow's `github-pages` environment is created on the first run.

## The shell's own tests

The shell's suites run against a **fixture project** (`tests/fixtures/projects/fixture/apps/docs/`, whose folder shape is what `projectOf` derives a project's name from) and the fixture base, so they need no project's build: the routes, loaders, page metadata, Markdown and link checker run on the fixture's two pages; `tests/app/cli/assemble.test.ts` writes fixture workspaces in a temporary folder and proves that the assembler lists a second project without a change to the shell, and skips a project without a docs app or without built pages; `tests/files/docs-workflow.test.ts` holds the workflow to generic path globs, the task runner and no project's name. `vite.config.ts` points the shell's test run at the fixture with `docsSiteConfig({ framework: false, … })`.

## Gates and gotchas

Run the gates through the package scripts, not the bare tools (a bare `vp lint` stops with "needs the effecttsgo plugin"):

```sh
npx turbo run lint typecheck test # this package's gates
npm run lint                      # house-lint: effect-tsgo --tsrs-lint vp lint, then one summary line
npm run typecheck                 # effect-tsgo tsc -p tsconfig.json
npm test                          # vp test; the suites of the built sub-site run in each project's own tests
npm run test:coverage             # HOUSE_COVERAGE=true vp test
```

- **The suites of the built site need Chromium** (`npx playwright install --only-shell chromium`, once) in the project that runs them.
- **React Router writes route typings** into `.react-router/types/` below a path made of the relative path to its `appDirectory`; with the app in the shell, that path can land inside a project's `src/app/`, with imports that do not resolve from there, and React Router has no option to write them elsewhere. Nothing imports them, so the shell's React Router configuration (`src/app/vite/react-router-site.ts`, `removeLeakedTypings`) removes them from the project's sources when a build ends, and the root `.gitignore` keeps them out of the status, the formatter and the linter. A dev server leaves them in place until its next build, and its project's `tsconfig.json` `exclude`s `src/app/**/+types`, so the type check never sees them (a test in `tests/files/contribution-typings.test.ts` requires the exclusion of every project).
- **The fumadocs-mdx macro** reads `dir` and `async` of `defineDocs` from the source text and rejects a spread; the shell's fixture shows the call.
- **The pages are React**: a project's rule of plain `.ts` Effect UI views does not reach this app; the package's exemptions are in `vite.config.ts`, each with its reason.
