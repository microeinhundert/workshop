# release-kit

`@microeinhundert/release-kit` releases a Project's targets (npm packages, GitHub Pages sites, files on a GitHub Release) into its lanes from GitHub Actions, driven by one `release.config.ts` per Project. It plans every run from durable state (changesets, manifests, tags, registries, GitHub Releases and Deployments), acts through steps that check before they write, and stores no state of its own.

## Workspaces

- [`packages/release-kit/`](packages/release-kit/README.md): `@microeinhundert/release-kit`, the command line and the library that exports `defineConfig` and the configuration types. It is published to npm.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/release-kit-docs`, release-kit's docs contribution to the docs shell, served at `/release-kit/`, with its reference generated from the package's code.

## Usage

`npm install --save-dev @microeinhundert/release-kit` in a repository that uses npm workspaces and Changesets. The package's [README](packages/release-kit/README.md) has a quick start and links the guides.

## Development

[`AGENTS.md`](AGENTS.md) says where new code goes and how the package differs from the repository's conventions. release-kit releases itself: a change to what the package does for its users adds a changeset naming `@microeinhundert/release-kit`, and its own release pull request versions it ([Releasing release-kit](docs/agents/releasing-release-kit.md)).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for release-kit.
- [`.agents/skills/releasing/`](.agents/skills/releasing/SKILL.md): the skill agents operate release-kit with in this repository.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- [`docs/adr/`](docs/adr): its decisions, 0020 to 0028, 0043 and 0046.
- [`packages/release-kit/tooling/models/`](packages/release-kit/tooling/models/README.md): the TLA+ model of its step protocol, checked by the package's `npm run test:models`.
