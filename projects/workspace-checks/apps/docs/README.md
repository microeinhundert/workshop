# @microeinhundert/workspace-checks-docs

The documentation of [`@microeinhundert/workspace-checks`](../../packages/workspace-checks/README.md): its guides, the examples they embed and its generated reference. It is the package's **docs contribution** to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which builds it into the sub-site at https://microeinhundert.com/workspace-checks/. The app is private and never published.

## Usage

`npm run dev` serves the site with hot reload. `npm run build` writes the generated reference pages, then the prerendered sub-site into `dist/pages/`, with `dist/project.json` beside it for the shell's assembler. How a docs app plugs into the shell (the contribution module, the base path, the shared suites) is the shell's README.

## Development

Lint, the type check and the tests read workspace-checks' types from its build and run its reference tooling, so build it first; turbo does for every task: `npx turbo run lint typecheck test`. `npm test` builds what is missing or older than its sources by itself: workspace-checks, then the site in `dist/pages`, which the built-site suites read. They need Chromium (`npx playwright install --only-shell chromium`, once). A single suite runs from the repository root with `npx vp test run <file> --root projects/workspace-checks/apps/docs`.

[`AGENTS.md`](AGENTS.md) holds how the guides are kept true to the code and how the site is organised.
