# workspace-checks

A configurable kit of whole-repository checks for an npm-workspaces monorepo: where each workspace sits and what it is called, which workspaces depend on which, where a project's name may appear, the retired names, each project's own files and the Markdown links. One command line, `workspace-checks`, runs them from one `workspace-checks.config.ts` at the repository root and compares what they find with the repository's baseline of known Violations. The code names no repository: the configuration describes the one it checks. The package is public and is released to npm from its first release on.

## Workspaces

- [`packages/workspace-checks/`](packages/workspace-checks/README.md): `@microeinhundert/workspace-checks`, the command line and a library for writing Checks, with a `./testing` export to test them.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/workspace-checks-docs`, its docs site.

## Usage

Install it with `npm install --save-dev @microeinhundert/workspace-checks`; the package README has the quick start and [microeinhundert.com/workspace-checks](https://microeinhundert.com/workspace-checks/) the guide.

## Development

The gates run through each workspace's scripts, as the [package's](packages/workspace-checks/README.md#development) and the [docs app's](apps/docs/README.md) READMEs say.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for workspace-checks.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- Its decisions are the repository's ADR 0030 (a configurable kit) and ADR 0031 (published from this folder), in `docs/adr/` at the repository root.
