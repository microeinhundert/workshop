# harness-kit

Policies for agent harnesses, run as Claude Code hooks from one TypeScript configuration. It is published to the npm registry as `@microeinhundert/harness-kit`.

## Workspaces

- [`packages/harness-kit`](packages/harness-kit/README.md): the kit, `@microeinhundert/harness-kit`.
- [`packages/shell-syntax`](packages/shell-syntax/README.md): its shell parser, `@microeinhundert/harness-kit-shell-syntax`, bundled into the kit and not published.
- [`apps/docs`](apps/docs/README.md): the documentation, `@microeinhundert/harness-kit-docs`, which the repository's docs site serves at `/<base>/harness-kit/`.

## Usage

Install the kit from npm and follow its [quick start](packages/harness-kit/README.md#usage); the guides are on the documentation site.

## Development

Contributors read [`AGENTS.md`](AGENTS.md), then the `AGENTS.md` of the workspace they touch. The release steps are in the kit's [`AGENTS.md`](packages/harness-kit/docs/agents/releasing.md).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for harness-kit.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- [`docs/adr/`](docs/adr): its decisions, 0008 to 0014, 0016 to 0019, 0028, 0032, 0045 and 0047.
- [`docs/reference-harness/`](docs/reference-harness): the reference harness the kit is measured against, with its inventory of cases.
