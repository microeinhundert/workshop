# workspace-checks: agent instructions

workspace-checks is the configurable kit of whole-repository checks for an npm-workspaces monorepo, built on the shared kit foundation as a tool of the harness kit's family; it is to be published from this repository to the npm registry as `@microeinhundert/workspace-checks` ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the code is

- The package is [`projects/workspace-checks/packages/workspace-checks/`](packages/workspace-checks/README.md); where new code goes, how it is tested and how it is released are in its [`AGENTS.md`](packages/workspace-checks/AGENTS.md). Its users' documentation is the docs site below.
- Its docs contribution is [`apps/docs/`](apps/docs/README.md), served by the repository's docs shell at `/<base>/workspace-checks/`. A change to the public surface (a command or flag, a configuration key, a built-in constructor or its options) updates the hand-written guides that cover it in the same change; the reference pages are generated from the code, and the contribution's tests fail when a guide names a command, flag, key or constructor the code lacks, or a built-in constructor or command has no section.
- The package follows the repository's conventions ([`docs/conventions.md`](../../docs/conventions.md)); its design is spec #1371.
- Its code names nothing of this repository: a built-in Check reads what a repository decides from the configuration. This repository's own Checks are a shared package, `@microeinhundert/repository-checks`, built on this package's library (ADR 0031).

## The repository runs on the kit

The repository is the kit's first consumer: its root `workspace-checks.config.ts` places the Checks with the repository's layout and name lists, its root `workspace-checks.baseline.json` records the known Violations, and the root `workspace:check` turbo task runs `workspace-checks check` from the package's source (`MICROEINHUNDERT_SOURCE=true`, which the kit's launcher reads), so it needs no build, and `npm run check` and CI run it. A change to a built-in Check runs against the real repository there; a Violation it now finds is fixed, or recorded with `workspace-checks baseline sync` when it is to be fixed later.

## Domain

- The kit's terms are in [`GLOSSARY.md`](GLOSSARY.md): a Check, a Violation, an Entry, a Baseline, each in its one sense, the same words as the harness kit's for the same ideas.
- Its decisions are the repository's ADR 0030 (a configurable kit, with the harness kit's conventions as its contract) and ADR 0031 (published from this folder, and shared code may depend on it as on any npm package), in `docs/adr/` at the repository root.
