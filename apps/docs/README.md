# @studio/docs

The documentation site of harness-kit ([`packages/harness-kit/`](../../packages/harness-kit/README.md)): [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index, and served by GitHub Pages at <https://microeinhundert.github.io/flux-person-compose-studio/> ([ADR 0014](../../docs/adr/0014-harness-kit-docs-are-a-static-fumadocs-site.md)). `npm run dev` serves it with hot reload below the base path, at `http://localhost:5173/flux-person-compose-studio/`; `npm run build` writes the site, laid out as Pages serves it, into `dist/pages/`.

## Every page is prerendered, and search runs in the browser

`react-router.config.ts` turns server rendering off and lists what the build prerenders (`prerenderPaths`, `src/app/vite/prerender-paths.ts`): the routes without parameters of `src/app/routes.ts` (the landing page and the search index) and one docs page per MDX file of `content/docs/`. Each page is written as HTML, with the `.data` file a navigation in the browser loads in its place, and the fallback page answers any other path in the browser. The search index route (`src/app/http/search-index.ts`) is prerendered to the file `api/search`, which the search dialog (`src/shared/ui/search-dialog.tsx`) downloads once and searches in the browser. A docs URL that names no page fails its prerender, and so the build (`docsPageData`, `src/pages/docs/docs-page/docs-page-queries.ts`).

## Every URL starts with the Pages base path

GitHub Pages serves the repository's site below its name, so `SITE_BASE` (`src/shared/model/docs-site.ts`, `/flux-person-compose-studio/`) is React Router's `basename` and Vite's `base`: links, scripts, stylesheets and the search index's address start with it. React Router writes the prerendered pages into `dist/client/flux-person-compose-studio/` and the assets beside them; when the build ends, `layOutForPages` (`src/app/vite/pages-layout.ts`) copies both to the top of `dist/pages/`, the folder Pages serves under the base path, with the fallback page as `404.html`, which Pages answers a path with no file with.

`tests/app/routes.build.test.ts` serves `dist/pages/` below the base path as Pages does, with files only, and checks the landing page, the guide with its sidebar and search button, every page, script and stylesheet they reference, the data a navigation loads, the fallback page and a search of the exported index; turbo builds the site before the tests (`turbo.json`).

## Deploying to GitHub Pages

`.github/workflows/docs.yml` builds, tests, lints, type-checks and format-checks the site on every pull request and push that changes `apps/docs/`, harness-kit or shell-syntax (the code its reference pages are generated from), or the lockfile, and on a push to `main` deploys `dist/pages/` with the Pages actions. Before it first deploys, a repository admin sets **Settings → Pages → Build and deployment → Source** to **GitHub Actions**; the workflow's `github-pages` environment is created on the first run. The deploy job stops when Pages serves the repository under another path than `SITE_BASE` (a renamed repository or a custom domain), since every link of the build starts with it.

## Where the content goes

- **Guides** are MDX files in `content/docs/`, in the order `content/docs/meta.json` lists them; a folder with its own `meta.json` is a section of the sidebar. The hand-written guides of #741 go in `content/docs/guides/`.
- **Reference pages** are generated from harness-kit's code at build time into `content/docs/reference/`, which git ignores: `npm run build` and `npm run dev` first run `src/app/cli.ts`, which reads `dist/reference.json` beside `@studio/harness-kit`'s bundle (written by the kit's own build from its `effect/cli` command tree, configuration Schema, protocol Schemas, constructors and presets; turbo builds the kit first) and writes one page each for the command line, the configuration, the protocol, the built-in Policies and the presets (`src/shared/model/reference/`). `tests/shared/model/reference/reference-pages.test.ts` fails when a command, configuration key, operation, built-in Policy or preset has no section, and `tests/app/routes.build.test.ts` checks the pages the build serves.
- **The kit's own docs** are rendered from `packages/harness-kit/docs/*.md` at build time into `content/docs/how-it-works/` (git-ignored, written by the same step as the reference, `src/shared/model/kit-docs-pages.ts`), in the order the kit's README lists them, with their first heading as the title and their links to each other pointing at the site's pages; no prose of the kit is copied into `content/`.
- **Names the docs give** are checked against the code: `tests/shared/model/docs-names.docs.test.ts` fails when a hand-written page, the kit's README or one of its `docs/` files names a `harness-kit` command or flag, an entry's `use`, a `preset`, a `contracts.<contract>.<operation>` or a configuration key (the configuration's `` `key` ``) that `dist/reference.json` does not have (`src/shared/model/docs-names.ts`).
- **The landing page** is `src/pages/home-page/home-page.tsx`.

## The app is React, unlike the Site

The pages are React components (`.tsx`), because fumadocs is a React framework; the Site's rule of plain `.ts` Effect UI views (`apps/site/AGENTS.md`) does not reach this app. The house rules apply as everywhere else; the package's exemptions are in `vite.config.ts`, each with its reason: React Router takes the route table, a route's component and its configuration as default exports, and calls the prerender list and a route's loader outside any application runtime.
