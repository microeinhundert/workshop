# @microeinhundert/perihelion-docs

This app is the documentation for people who program the Perihelion stage: guides to its lights, visuals and Remote Control, with example requests and client programs. The reference is generated from the schemas of the stage's client ([`@microeinhundert/perihelion-remote-control`](../../packages/remote-control/README.md)) and from its command line. The app is a docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/perihelion/`. The app is private.

## Usage

- `npm run dev` serves the site with hot reload.
- `npm run build` writes the sub-site into `dist/pages/`.
- `npx vp preview dist --outDir pages --base /perihelion/` serves the built sub-site as it is deployed. If you reload a page, put a `/` at the end of its address first: without it, this server shows the landing page.

The first two commands generate the reference pages first. No command needs an engine or a running stage.

## Development

`npm test` builds the site if `dist/pages` is missing or old. The browser suites need Chromium. Install it once: `npx playwright install --only-shell chromium`. To run one suite, use this command at the repository root: `npx vp test run <file> --root projects/perihelion/apps/docs`. Contributors read [`AGENTS.md`](AGENTS.md).
