# harness-kit

harness-kit is a kit of guardrails for coding agents. You write one TypeScript configuration, and the kit runs its Policies as Claude Code hooks.

## Workspaces

- [`packages/harness-kit/`](packages/harness-kit/README.md): `@microeinhundert/harness-kit`, the kit. It is published to npm.
- [`packages/shell-syntax/`](packages/shell-syntax/README.md): `@microeinhundert/harness-kit-shell-syntax`, the shell parser that the kit bundles. It is private.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/harness-kit-docs`, the documentation. The docs site serves it at `/harness-kit/`. It is private.

## Usage

Install the kit from npm and follow its [quick start](packages/harness-kit/README.md#usage). The guides are on the [documentation site](https://microeinhundert.com/harness-kit/).

## Development

Contributors read [`AGENTS.md`](AGENTS.md), then the `AGENTS.md` of the workspace that they change. [Releasing](packages/harness-kit/docs/agents/releasing.md) gives the steps of a release.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions.
- [`GLOSSARY.md`](GLOSSARY.md): the terms.
- [`docs/adr/`](docs/adr): the decisions.
- [`docs/reference-harness/`](docs/reference-harness): the harness that the kit is measured against, with its inventory of cases.
