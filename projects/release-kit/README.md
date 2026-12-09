# release-kit

`@microeinhundert/release-kit`: releases a Project's targets (npm packages, a Pages site, later Workers and container images) into its lanes from GitHub Actions, driven by one `release.config.ts` per Project. It plans every run from durable state (changesets, manifests, tags, registries, GitHub Releases and Deployments), acts through steps that check before they write, and stores no state of its own. It names no project of this repository: the code is general and the configuration says what to release. The design is spec #1280; the package's own README is [`packages/release-kit/README.md`](packages/release-kit/README.md).

## Workspaces

- The package, `@microeinhundert/release-kit` (command line plus a library that exports only `defineConfig` and the configuration types), sits in [`packages/release-kit/`](packages/release-kit/).
- The user docs, `@microeinhundert/release-kit-docs`, sit in [`apps/docs/`](apps/docs/README.md): release-kit's docs contribution to the docs shell, served at `/release-kit/`, with its reference generated from the package's code.

## Releases

release-kit releases itself: its Project is the package's [`release.config.ts`](packages/release-kit/release.config.ts) (one npm target, tagged `release-kit@<version>`, staged on npm for a maintainer's two-factor approval), run by its thin workflow `.github/workflows/release-kit-release.yml` on every push to `main`. A change to what the package does for its users adds a changeset naming `@microeinhundert/release-kit`; release-kit's own release pull request versions it. The package README's "Releasing release-kit" has the steps and the version scheme.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for release-kit, with the package's layout.
- [`.agents/skills/releasing/`](.agents/skills/releasing/SKILL.md): the skill agents operate release-kit with in this repository.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- [`docs/adr/`](docs/adr/): its decisions, 0020 to 0027.
- [`tooling/models/`](tooling/models/README.md): the TLA+ model of its step protocol.
