# @studio/docs

The documentation site of harness-kit ([`packages/harness-kit/`](../../packages/harness-kit/README.md)): [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index, so any static host serves it ([ADR 0014](../../docs/adr/0014-harness-kit-docs-are-a-static-fumadocs-site.md)). `npm run dev` serves it with hot reload; `npm run build` writes the site into `dist/client/`.

## Every page is prerendered, and search runs in the browser

`react-router.config.ts` turns server rendering off and lists what the build prerenders (`prerenderPaths`, `src/app/vite/prerender-paths.ts`): the routes without parameters of `src/app/routes.ts` (the landing page and the search index) and one docs page per MDX file of `content/docs/`. Each page is written as HTML, with the `.data` file a navigation in the browser loads in its place, and `dist/client/__spa-fallback.html` answers any other path in the browser. The search index route (`src/app/http/search-index.ts`) is prerendered to the file `api/search`, which the search dialog (`src/shared/ui/search-dialog.tsx`) downloads once and searches in the browser. A docs URL that names no page fails its prerender, and so the build (`docsPageData`, `src/pages/docs/docs-page/docs-page-queries.ts`).

`tests/app/routes.build.test.ts` serves `dist/client/` as a static host does, with files only, and checks the landing page, the guide with its sidebar and search button, the data a navigation loads and a search of the exported index; turbo builds the site before the tests (`turbo.json`).

## Where the content goes

- **Guides** are MDX files in `content/docs/`, in the order `content/docs/meta.json` lists them; a folder with its own `meta.json` is a section of the sidebar. The hand-written guides of #741 go in `content/docs/guides/`.
- **Reference pages** generated from harness-kit's code at build time (#740) go in `content/docs/reference/`, written by the build, never by hand.
- **The landing page** is `src/pages/home-page/home-page.tsx`.

## The app is React, unlike the Site

The pages are React components (`.tsx`), because fumadocs is a React framework; the Site's rule of plain `.ts` Effect UI views (`apps/site/AGENTS.md`) does not reach this app. The house rules apply as everywhere else; the package's exemptions are in `vite.config.ts`, each with its reason: React Router takes the route table, a route's component and its configuration as default exports, and calls the prerender list and a route's loader outside any application runtime.
