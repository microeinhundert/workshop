# @microeinhundert/perihelion-docs

This app is the documentation for people who program the Perihelion stage: guides to its lights, visuals and Remote Control, with example requests and client programs. The reference is generated from the schemas of the stage's client ([`@microeinhundert/perihelion-remote-control`](../../packages/remote-control/README.md)) and from its command line. The app is a docs contribution to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which serves it at `/perihelion/`. The app is private.

## Usage

- `npm run dev` serves the site with hot reload.
- `npm run build` writes the sub-site into `dist/pages/`.

Both commands generate the reference pages first. They need no engine and no running stage.

## Development

`npm test` builds the site if `dist/pages` is missing or old. The browser suites need Chromium. Install it once: `npx playwright install --only-shell chromium`. To run one suite, use this command at the repository root: `npx vp test run <file> --root projects/perihelion/apps/docs`. Contributors read [`AGENTS.md`](AGENTS.md).
