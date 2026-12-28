# @microeinhundert/perihelion-docs

The documentation of programming the Perihelion stage: guides to its lights, its visuals and its Remote Control, the requests and client programs they embed, and a reference generated from the schemas of the stage's client ([`@microeinhundert/perihelion-remote-control`](../../packages/remote-control/README.md)) and the commands of its command line. It is private: Perihelion's **docs contribution** to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which builds it into the sub-site served at `/perihelion/`.

## Usage

`npm run dev` generates the reference pages and serves the site with hot reload. `npm run build` generates them and prerenders the sub-site into `dist/pages/`. Neither needs the engine or a running stage.

## Development

`npm test` builds the site first where `dist/pages` is missing or older than the pages, examples and code it is built from. The built-site suites need Chromium (`npx playwright install --only-shell chromium`, once). One suite runs from the repository root with `npx vp test <file> --root projects/perihelion/apps/docs`.

Its [`AGENTS.md`](AGENTS.md) says how the docs are kept true to the stage and how the guides are laid out.
