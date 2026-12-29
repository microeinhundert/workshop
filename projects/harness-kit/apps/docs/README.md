# @microeinhundert/harness-kit-docs

This app is the documentation of [`@microeinhundert/harness-kit`](../../packages/harness-kit/README.md): guides, examples, and a reference that is generated from the code of the kit. It is a docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/harness-kit/`. The app is private.

## Usage

- `npm run dev` serves the site with hot reload.
- `npm run build` writes the sub-site into `dist/pages/`.

Both commands generate the reference pages first. If the build of the kit is missing or old, they build the kit before that and say so. A server that runs does not see a later change to the kit. Start it again.

## Development

Run the gates through the package scripts, not with the bare tools. `vp lint` alone stops with "needs the effecttsgo plugin". `npm test` builds the kit and the site if they are missing or old. The browser suites need Chromium. Install it once: `npx playwright install --only-shell chromium`. Contributors read [`AGENTS.md`](AGENTS.md).
