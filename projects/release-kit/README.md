# release-kit

release-kit releases the targets of a Project from GitHub Actions: npm packages, GitHub Pages sites, and files on a GitHub Release. You describe each Project in one `release.config.ts`.

## Workspaces

- [`packages/release-kit/`](packages/release-kit/README.md): `@microeinhundert/release-kit`, the command line and the configuration library. It is published to npm.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/release-kit-docs`, the documentation. The docs site serves it at `/release-kit/`. It is private.

## Usage

Install the package from npm and follow its [quick start](packages/release-kit/README.md#usage). The guides are on the [documentation site](https://microeinhundert.com/release-kit/).

## Development

release-kit releases itself. If you change what the package does for its users, add a changeset that names `@microeinhundert/release-kit` ([Releasing release-kit](docs/agents/releasing-release-kit.md)). Contributors read [`AGENTS.md`](AGENTS.md).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions.
- [`.agents/skills/releasing/`](.agents/skills/releasing/SKILL.md): the skill that agents use to operate release-kit in this repository.
- [`GLOSSARY.md`](GLOSSARY.md): the terms.
- [`docs/adr/`](docs/adr): the decisions.
- [`packages/release-kit/tooling/models/`](packages/release-kit/tooling/models/README.md): the TLA+ models of the step protocol.
