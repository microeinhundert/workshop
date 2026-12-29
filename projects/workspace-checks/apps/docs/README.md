# @microeinhundert/workspace-checks-docs

This app is the documentation of [`@microeinhundert/workspace-checks`](../../packages/workspace-checks/README.md): guides, examples and a generated reference. It is a docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/workspace-checks/`. The app is private.

## Usage

- `npm run dev` serves the site with hot reload.
- `npm run build` writes the sub-site into `dist/pages/`.

Both commands generate the reference pages first.

## Development

`npm run lint`, `npm run typecheck` and `npm test` need the build of workspace-checks. They build it if its `dist/` is missing or old. `npm test` also builds the site if `dist/pages` is missing or old. The browser suites need Chromium. Install it once: `npx playwright install --only-shell chromium`. To run one suite, use this command at the repository root: `npx vp test run <file> --root projects/workspace-checks/apps/docs`. Contributors read [`AGENTS.md`](AGENTS.md).
