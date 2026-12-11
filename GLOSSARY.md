# Repository

The terms of the repository itself: how its projects and the code they share are laid out, whatever the projects are. Each project's own language is in its glossary, which [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists.

## Language

**Project**:
A product the repository holds, with every workspace, document and agent instruction of its own in one folder, `projects/<project>/`, named short and kebab-case. A project reaches another only through a package dependency its manifest declares.
_Avoid_: App, product folder, sub-repository; a release-kit **Project**, which is what one release configuration declares (the docs deploy is one that spans every project here)

**Shared package**:
A workspace outside every project folder, in the root `packages/` or `apps/`: stack-level (configuration presets, Effect helpers, test helpers, architecture lint, the repository checks, the docs shell) or used by at least two projects. Of a project's packages it may depend only on a published one, as on any npm package, and its name never starts with a project's.
_Avoid_: Common package, core, util package

**Consumption point**:
A file outside a project's folder that may name the project because it consumes it: a dependency entry or the lockfile, an import specifier, a command invocation in a script or a generated settings file, a workflow named after the project, or the glossary map. The repository checks list each one with its reason; prose, identifiers, comments, examples, fixtures and file names never qualify.
_Avoid_: Exception, whitelist entry, allowed mention

**Docs contribution**:
The documentation a project adds to the one docs site, from its own `projects/<project>/apps/docs/` workspace: its title and description, pages, page generators, components, landing content and examples. The docs shell finds it by that folder and serves it at `/<project>/`; a project without one has no docs.
_Avoid_: Docs plugin, docs package, microsite

**Workspace**:
A folder holding a `package.json` with a name that a glob of the root manifest's `workspaces` names (`apps/*`, `packages/*`, `projects/*/apps/*`, `projects/*/packages/*`), negations (`!`) taken out: a **Shared package**, a project's package or app. The list of workspaces is written once, in the root manifest, and read once, by `@microeinhundert/workspaces`, which every tool that needs it imports; the install action's cache paths and the root format scripts repeat the globs and are checked against it.
_Avoid_: Package folder, module, project (a **Project** holds workspaces, it is not one)
