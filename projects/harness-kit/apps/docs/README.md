# @microeinhundert/harness-kit-docs

The documentation of harness-kit ([`@microeinhundert/harness-kit`](../../packages/harness-kit/README.md)): its guides, examples, a reference generated from the kit's code, and the checks that compare them with it. The package is private. It is harness-kit's docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/harness-kit/` below the deployment's base path ([ADR 0014](../../docs/adr/0014-harness-kit-docs-are-a-static-fumadocs-site.md)): [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index.

## Usage

`npm run dev` serves the site with hot reload. `npm run build` writes the sub-site, laid out as Pages serves it, into `dist/pages/`, with `dist/project.json` beside it for the shell's assembler. Both first generate the reference pages from the kit's build (`dist/reference.json`), so build the kit first in a fresh checkout, or run them through turbo.

## Development

On macOS, use `TMPDIR=/private/tmp/ npm test` if the permissions examples report missing output.
The CLI prints canonical paths, so the temporary folder must also use the canonical path.

Run the gates through the package scripts, not the bare tools: a bare `vp lint` stops with "needs the effecttsgo plugin".

```sh
npx turbo run lint typecheck test # the kit's build, then this package's gates
npm run fmt:check
npm run lint
npm run typecheck
npm test
npm run test:coverage
```

The browser suites need Chromium (`npx playwright install --only-shell chromium`, once). Contributors read [`AGENTS.md`](AGENTS.md) for where content goes, what the checks hold the pages to and the style of the pages.
