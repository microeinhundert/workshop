# @microeinhundert/release-kit-docs

The documentation of release-kit ([`@microeinhundert/release-kit`](../../packages/release-kit/README.md)): its guides, the examples they embed and its reference pages, which are generated from release-kit's command tree and configuration Schema. It is private: release-kit's **docs contribution** to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which builds it into the sub-site served at `/release-kit/`.

## Usage

`npm run dev` generates the reference pages and serves the site with hot reload. `npm run build` generates them and prerenders the sub-site into `dist/pages/`.

## Development

Lint, the type check and the tests read release-kit's types and run its reference tooling, so `npm run lint`, `npm run typecheck` and `npm test` build release-kit first where its `dist/` is missing or older than its sources. `npm test` then builds the site where `dist/pages` is missing or older than the pages, examples and code it is built from. The built-site suites need Chromium (`npx playwright install --only-shell chromium`, once). One suite runs from the repository root with `npx vp test <file> --root projects/release-kit/apps/docs`.

Its [`AGENTS.md`](AGENTS.md) says how the docs are kept true to the code and how the guides are laid out.
