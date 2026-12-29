# Workshop

One monorepo of agent-built projects on one stack: Effect 4 on Node.js, built with Vite+ and run by [Turborepo](https://turborepo.dev). Every project owns one folder under [`projects/`](projects/); everything outside the project folders is shared and names no project. [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects and their glossaries.

## Workspaces

```
projects/<project>/  one project: apps/, packages/, docs/ (adr/ and its documents),
                     AGENTS.md, GLOSSARY.md, README.md, .agents/ (its skills and rules)
packages/            the shared packages, each with its README
apps/docs/           the docs shell: one site that serves each project's docs at /<project>/
apps/storybook/      the Storybook shell: one Storybook with the interface parts of every project
docs/                the repository-wide decisions (adr/), the agents' setup (agents/) and the
                     shared conventions (conventions.md, with a reference per topic in conventions/)
```

The repository is one npm workspace (`apps/*`, `packages/*`, `projects/*/apps/*`, `projects/*/packages/*`).

A package is shared only when it is stack-level or used by at least two projects. A shared package depends on no project's private package (a project's published package it may use as any npm package, [ADR 0031](docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md)), and a project reaches another only through a package dependency its manifest declares. Outside a project's folder, its name appears only where something consumes it: [`@microeinhundert/workspace-checks`](projects/workspace-checks/packages/workspace-checks/README.md) checks this, with every allowed place listed and its reason. The decision is [ADR 0015](docs/adr/0015-one-monorepo-of-projects.md).

### Adding a project

1. Create `projects/<project>/` (a short, kebab-case name) with its `README.md` and `AGENTS.md` (and a `CLAUDE.md` symlink to it), and list its `GLOSSARY.md` in `GLOSSARY-MAP.md` once it has one.
2. Put its workspaces in `projects/<project>/apps/` and `projects/<project>/packages/`, named `@microeinhundert/<project>-<name>`, then run `npm install`. The workspace globs, Turborepo and CI pick them up without a change.
3. Give it docs, if it has any, as a docs contribution in `projects/<project>/apps/docs/` ([`apps/docs/README.md`](apps/docs/README.md)); the docs site serves it at `/<project>/`.
4. Give its releases and deployments workflows of their own, named after it (`.github/workflows/<project>*.yml`), and tag its releases `<project>@x.y.z`.

## Development

Turborepo runs the workspaces' tasks ([`turbo.json`](turbo.json) and each package's `turbo.json`):

```sh
npm ci                    # install every package; patches TypeScript for Effect and generates the CSS-module typings
npm run check             # format check, lint, type check, tests, models, hook settings and structure checks, then package boundaries
npm run check:agent       # the same check in the background; `-- wait` prints its verdict, and whether time limits are all that failed
npm run build             # build every workspace
npm run watch             # rerun format check, lint, type check and tests for the files you change
npm run test:coverage     # every package's tests with coverage, failing below 90% of the lines, branches or functions of its source
npm run storybook         # open every project's interface parts in one Storybook, redrawn as you edit
npm run storybook:review  # show the parts and screens your branch changed, on a page of this machine
npm run fmt               # format every package and the files the root owns
npm run lint:workflows    # lint the GitHub workflows as CI does: actionlint with shellcheck (Docker, or both on the PATH)
```

- **Load.** `npm run check` runs a third as many tasks at once as the machine has logical processors, and each Vitest as many workers: with a Vitest for every processor, each with a worker for nearly every processor, tests ran into their time limits by the check's own load. A change to one of the two numbers of the root `check` script is measured without the cache, with `--force` added to its `turbo run`.
- **Memory.** A bare `turbo run` runs one task per logical processor, and the type check of the largest workspace took up to 1 GiB of memory (read on 29 December; the record before said 3 to 4 GB), beside the tests and builds that run with it. A task that ends with `exited (137)` and a bare `Killed` line was killed for lack of memory, not failed: stop what else holds memory and rerun it, or pass `--concurrency=2`.
- **Git worktrees** share the main checkout's Turborepo cache, and each needs its own `npm ci`: without its own `node_modules`, its apps run the main checkout's packages.
- **There is no root `tsconfig.json`.** A package imports its own modules through Node subpath imports (`#src/*`, `#tests/*`), so its imports resolve the same wherever another package type-checks them.
- **The browser suites** launch Chromium as the pinned Playwright does: `npx playwright install --only-shell chromium` installs it, as CI does. Where that revision is missing they use the newest Chromium build installed beside it; where none is installed, every browser case fails with `browserType.launch: Executable doesn't exist at …`.

### CI

The workflows in [`.github/workflows/`](.github/workflows/) explain themselves in their comments. CI runs the gates of every workspace on every push to `main` and on every pull request and names no project; a project's own checks, releases and deployments are workflows named after it. A pull request also runs the release tooling's check of its changesets.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions, which every project's own add to.
- [`docs/conventions.md`](docs/conventions.md): the conventions of every TypeScript package and of every README: the core that holds for every change, and the index of the references in `docs/conventions/`, one per topic.
- [`GLOSSARY.md`](GLOSSARY.md) and [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md): the repository-wide terms, and the index of every project's glossary.
- [`docs/adr/`](docs/adr/): the repository-wide decisions.
