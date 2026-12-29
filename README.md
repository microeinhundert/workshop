# Workshop

One monorepo of agent-built projects on one stack: Effect 4 on Node.js, built with Vite+ and run by [Turborepo](https://turborepo.dev). [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects.

## Workspaces

Every project owns one folder under [`projects/`](projects/), with its apps, packages and decisions. Everything outside is shared and names no project: the packages in [`packages/`](packages/), and in [`apps/`](apps/) the one docs site and the one Storybook that show every project's part. [ADR 0015](docs/adr/0015-one-monorepo-of-projects.md) says why, and [`@microeinhundert/workspace-checks`](projects/workspace-checks/packages/workspace-checks/README.md) holds the repository to it.

### Adding a project

1. Create `projects/<project>/` (a short, kebab-case name) with its `README.md` and `AGENTS.md` (and a `CLAUDE.md` symlink to it), and list its `GLOSSARY.md` in `GLOSSARY-MAP.md` once it has one.
2. Put its workspaces in `projects/<project>/apps/` and `projects/<project>/packages/`, named `@microeinhundert/<project>-<name>`, then run `npm install`. The workspace globs, Turborepo and CI pick them up without a change.
3. Give it docs, if it has any, as a docs contribution in `projects/<project>/apps/docs/` ([`apps/docs/README.md`](apps/docs/README.md)); the docs site serves it at `/<project>/`.
4. Give its releases and deployments workflows of their own, named after it (`.github/workflows/<project>*.yml`), and tag its releases `<project>@x.y.z`.

## Development

```sh
npm ci                    # install every package
npm run check             # every gate CI runs
npm run check:agent       # the same check in the background; `-- wait` prints its verdict
npm run watch             # rerun format check, lint, type check and tests for the files you change
npm run storybook         # open every project's interface parts in one Storybook
npm run storybook:review  # show the parts and screens your branch changed, on a page of this machine
npm run lint:workflows    # lint the GitHub workflows as CI does (Docker, or actionlint and shellcheck on the PATH)
```

- **Load.** `npm run check` runs a third as many tasks at once as the machine has logical processors, and each Vitest as many workers: with more, tests ran into their time limits by the check's own load. Measure a change to one of the two numbers with `--force` added to its `turbo run`.
- **Memory.** A task that ends with `exited (137)` and a bare `Killed` line was killed for lack of memory, not failed: stop what else holds memory and rerun it, or pass `--concurrency=2`.
- **Git worktrees** each need their own `npm ci`: without it, their apps run the main checkout's packages.
- **There is no root `tsconfig.json`.** A package imports its own modules through Node subpath imports (`#src/*`, `#tests/*`), so its imports resolve the same wherever another package type-checks them.
- **The browser suites** need the Chromium of the pinned Playwright: `npx playwright install --only-shell chromium`.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions, which every project's own add to.
- [`docs/conventions.md`](docs/conventions.md): the conventions, with an index of their references.
- [`GLOSSARY.md`](GLOSSARY.md): the repository-wide terms.
- [`docs/adr/`](docs/adr/): the repository-wide decisions.
