# @microeinhundert/release-kit-docs

This app is the documentation of [`@microeinhundert/release-kit`](../../packages/release-kit/README.md): guides, examples, and a reference that is generated from the command tree and the configuration Schema. It is a docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/release-kit/`. The app is private.

## Usage

- `npm run dev` serves the site with hot reload.
- `npm run build` writes the sub-site into `dist/pages/`.

Both commands generate the reference pages first.

## Development

`npm run lint`, `npm run typecheck` and `npm test` need the build of release-kit. They build it if its `dist/` is missing or old. `npm test` also builds the site if `dist/pages` is missing or old. The browser suites need Chromium. Install it once: `npx playwright install --only-shell chromium`. To run one suite, use this command at the repository root: `npx vp test run <file> --root projects/release-kit/apps/docs`. Contributors read [`AGENTS.md`](AGENTS.md).
