# harness-kit

`@microeinhundert/harness-kit`: Policies for agent harnesses, run as Claude Code hooks from one TypeScript configuration, published from this repository to GitHub Packages and released by `harness-kit@x.y.z` tags. The kit's own README is [`packages/harness-kit/README.md`](../../packages/harness-kit/README.md).

## Workspaces

- The kit, `@microeinhundert/harness-kit`, and its shell parser, `@microeinhundert/harness-kit-shell-syntax` (bundled into the kit, not published), still sit in the repository's root `packages/` (`packages/harness-kit`, `packages/shell-syntax`). Moving them into `packages/` of this folder needs a person, since the repository's `harness.config.ts` names the kit's path and the kit refuses agent edits to it (#1053).
- [`apps/docs`](apps/docs/): harness-kit's docs contribution, `@microeinhundert/harness-kit-docs`, which the repository's docs site serves at `/<base>/harness-kit/`.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for harness-kit.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- [`docs/adr/`](docs/adr/): its decisions, 0008 to 0014.
- [`docs/reference-harness/`](docs/reference-harness/): the reference harness the kit is measured against, with its inventory of cases.
