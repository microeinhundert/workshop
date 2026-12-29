# workspace-checks

workspace-checks is a configurable kit of checks for a whole monorepo with npm workspaces. One command runs the Checks that you put in one configuration. It then compares the result with a baseline of known Violations.

## Workspaces

- [`packages/workspace-checks/`](packages/workspace-checks/README.md): `@microeinhundert/workspace-checks`, the command line and the library to write Checks. It is published to npm.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/workspace-checks-docs`, the documentation. The docs site serves it at `/workspace-checks/`. It is private.

## Usage

Install the package from npm and follow its [quick start](packages/workspace-checks/README.md#usage). The guides are on the [documentation site](https://microeinhundert.com/workspace-checks/).

## Development

Contributors read [`AGENTS.md`](AGENTS.md).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions.
- [`GLOSSARY.md`](GLOSSARY.md): the terms.
