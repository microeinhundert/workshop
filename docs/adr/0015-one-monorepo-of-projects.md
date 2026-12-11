# One monorepo of projects, with every project in its own folder

- Status: accepted, its boundary rule amended by [0031](../../projects/workspace-checks/docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md) (a shared package may depend on a project's published package)
- Date: 2026-12-02
- Issue: #1007. Earlier decisions of the projects that named locations, the docs app or the base path say in their status where this one supersedes or amends them.

## Context

The repository was built around its first product and named after it, then took in a second, unrelated one, and is to hold every further agent-built project on the same Effect stack. Its shape said "one product": every workspace sat flat in `apps/` and `packages/`, one npm scope served projects and shared code alike, shared tooling carried the first project's names, shared packages held project code, and the conventions every package follows lived inside one project. A third project had no obvious place, and would have inherited another project's names wherever it touched shared code.

## Decision

One monorepo, named `workshop`, in which every project owns one folder and everything outside the project folders is generic.

- **Projects.** Each project lives in `projects/<project>/` (a short kebab-case name) with its own `apps/`, `packages/`, `docs/` (its decisions in `docs/adr/` and its working documents), `AGENTS.md`, `GLOSSARY.md` and `README.md`. `projects/` and a project folder are plain folders, never workspaces.
- **Shared code.** The root `packages/` and `apps/` hold only what is stack-level or used by at least two projects: the configuration presets, the Effect and test helpers, the architecture lint, the repository checks and the docs shell. A shared package depends on no project.
- **Names.** Every workspace is named under `@microeinhundert/`: a shared package `@microeinhundert/<name>`, a project's packages `@microeinhundert/<project>-<name>` (its main package may be `@microeinhundert/<project>`). The shared lint rules are `house/…`; a project's own rules carry the project's namespace.
- **Boundaries.** A project reaches another only through a package dependency its manifest declares; shared code never reaches a project. Outside a project's folder, its name appears only at a consumption point (a term of `GLOSSARY.md`), listed with its reason in the root `workspace-checks.config.ts` ([ADR 0030](../../projects/workspace-checks/docs/adr/0030-workspace-checks-is-a-configurable-kit.md)), whose structure checks fail on any other mention, on a retired name and on a workspace outside its place.
- **Knowledge.** The root holds the repository-wide decisions (`docs/adr/`), the shared conventions (`docs/conventions.md`), the agent harness and `GLOSSARY.md` of repository-wide terms; `GLOSSARY-MAP.md` indexes every context's glossary. ADR numbers stay unique across the repository.
- **Docs.** One docs site and one Pages deployment. A project contributes its docs from `projects/<project>/apps/docs/` and is served at `/<base>/<project>/`; the shell at `apps/docs/` lists the projects at `/` and names none of them.
- **CI and releases.** The general CI workflow runs every workspace's gates through Turborepo and names no project; what one project needs is a task of that project or a workflow named after it. A project's releases are tagged `<project>@x.y.z`.

## Considered options

- **A repository per project.** Rejected for now: the projects share their stack, tooling and agent harness, and each repository would carry its own copy of them.
- **Keep the flat layout and add naming rules only.** Rejected: nothing would show which workspace belongs to which project, and the rules could not be checked from the folder structure.
- **One scope per project.** Rejected: two scopes were already a second naming scheme, and a scope per project multiplies it.

## Consequences

- A new project starts by adding a folder under `projects/`; no root configuration, workflow or document learns its name, except at a consumption point that truly consumes it.
- A project that is published stays in this repository; no project is planned to move into a repository of its own.
- The docs site's base path follows the repository's Pages configuration rather than a name in the source.
- Release tags carry their project's name; earlier unprefixed tags remain as history.
