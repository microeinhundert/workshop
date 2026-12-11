# workspace-checks

`@microeinhundert/workspace-checks`: a configurable kit of whole-repository checks for an npm-workspaces monorepo (where each workspace sits and what it is called, which workspaces depend on which, where a project's name may appear, the retired names, each project's own files, the Markdown links), run by one command line, `workspace-checks`, from one `workspace-checks.config.ts` at the repository root and compared with the repository's baseline of known Violations. It names no project of this repository: the code is general and the configuration describes the repository it checks. The design is spec #1371 and the repository's ADR 0030; ADR 0031 decides that it is published to the npm registry from this folder. The package's own README is [`packages/workspace-checks/README.md`](packages/workspace-checks/README.md).

## Workspaces

- The package, `@microeinhundert/workspace-checks` (command line plus a library for writing Checks, with a `./testing` export to test them), sits in [`packages/workspace-checks/`](packages/workspace-checks/).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for workspace-checks.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- Its decisions are the repository's ADR 0030 and ADR 0031 (`docs/adr/` at the repository root), taken while the package was shared.
