# harness-kit's docs are a static fumadocs site on React Router

- Status: accepted, amended by the repository's [0015](../../../../docs/adr/0015-one-monorepo-of-projects.md) (the docs app is a shell of every project's docs, served below the Pages base path at `/<project>/`)
- Date: 2026-12-01
- Issue: #738 (part of #643)

## Context

harness-kit is published for other projects (ADR 0013), whose readers need its documentation somewhere other than the package's Markdown files in this repository: guides, and reference pages generated from the code so they cannot drift (#740, #741). The repository's only web frontend, the Site, is built on Effect UI with plain `.ts` views (ADR 0006), which has no documentation framework.

## Decision

The docs are their own app, `apps/docs/` (`@microeinhundert/docs`), built with fumadocs on React Router and Vite and prerendered to static HTML, with a search index exported at build time and searched in the browser. GitHub Pages serves it from this repository (#739). The app follows the repository's tooling and house rules; its pages are React components, since fumadocs is a React framework.

## Considered options

- **Effect UI pages written for the docs.** Rejected: navigation, search, MDX, code highlighting and the table of contents would all be written by hand.
- **fumadocs on Next.js.** Rejected: a second build tool beside Vite, and a static export with more restrictions than React Router's prerendering.
- **Server rendering on a host with a runtime.** Rejected: the docs change only when the repository does, so static files answer every request.

## Consequences

- The repository holds React and `.tsx` files in `apps/docs/` only; the Site stays on Effect UI.
- A page exists only if the build prerendered it; a path with no file is answered in the browser.
- Amended by the repository's 0015: the app is now the repository's docs shell (`apps/docs/`, `@microeinhundert/docs`), and harness-kit's pages, generators and tests are its contribution in `projects/harness-kit/apps/docs/` (`@microeinhundert/harness-kit-docs`), served at `/<base>/harness-kit/`.
