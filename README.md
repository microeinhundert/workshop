# Workshop

Workshop is a monorepo of projects that agents build on one stack: Effect 4 on Node.js, built and run with [Vite+](https://viteplus.dev). [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects.

## Workspaces

- [`projects/`](projects/): one folder for each project, with its apps, packages and decisions.
- [`packages/`](packages/): the packages that projects share. They name no project.
- [`apps/`](apps/): the docs site and the Storybook. Each shows the part of every project.

[`@microeinhundert/workspace-checks`](projects/workspace-checks/packages/workspace-checks/README.md) enforces this layout.

### Adding a project

1. Create `projects/<project>/`. Use a short name in kebab-case.
2. Add a `README.md`, an `AGENTS.md` and a `CLAUDE.md` that is a symlink to `AGENTS.md`.
3. If the project has a `GLOSSARY.md`, list it in `GLOSSARY-MAP.md`.
4. Put the workspaces in `projects/<project>/apps/` and `projects/<project>/packages/`. Name them `@microeinhundert/<project>-<name>`.
5. Run `npm install`. The workspace globs, Vite+ and CI find the workspaces without a change.
6. If the project has docs, add a docs contribution in `projects/<project>/apps/docs/` ([`apps/docs/README.md`](apps/docs/README.md)). The docs site serves it at `/<project>/`.
7. If the project has releases or deployments, give them their own workflows, `.github/workflows/<project>*.yml`. Tag the releases `<project>@x.y.z`.

## Development

The repository supports three environments equally: a local Mac, a local Linux computer, and cloud sessions of an agent. You need Node.js (the version in [`package.json`](package.json)) and Git. A few parts need more, and their README names it. [`docs/agents/environments.md`](docs/agents/environments.md) says what is different in each environment.

```sh
npm ci                    # install every package
npm run check             # every gate CI runs
npm run check:agent       # the same check in the background; `-- wait` prints its verdict
npm run storybook         # open every project's interface parts in one Storybook
npm run storybook:review  # show the parts and screens your branch changed, on a page of this machine
npm run lint:workflows    # lint the GitHub workflows as CI does (Docker, or actionlint and shellcheck on the PATH)
```

- **Load.** `npm run check` runs one third as many tasks at a time as the machine has logical processors. Each Vitest uses the same number of workers. With more, the load of the check itself made tests time out. To change one of the two numbers for a run, set `VP_RUN_CONCURRENCY_LIMIT` or `VITEST_MAX_WORKERS`. To measure the change, first empty the cache with `npx vp cache clean`.
- **Cache.** A script that passed does not run again until a file or a variable that it read changes. `npx vp run --last-details` says for each task of the last run why it ran again.
- **Memory.** If a task ends with `exit code: 137` and a `Killed` line, the system stopped it because memory ran out. The task did not fail. Stop other programs that use much memory and run the task again, or run `VP_RUN_CONCURRENCY_LIMIT=2 npm run check`.
- **Git worktrees.** Run `npm ci` in each worktree. Without it, the apps there run the packages of the main checkout.
- **TypeScript.** There is no `tsconfig.json` at the root. A package imports its own modules through Node subpath imports (`#src/*`, `#tests/*`). These imports resolve to the same files when another package checks the types.
- **Browser suites.** They need the Chromium of the pinned Playwright. Install it once: `npx playwright install --only-shell chromium`. On Linux, `npx playwright install-deps chromium` installs the system libraries that it needs.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions. The `AGENTS.md` of each project adds to them.
- [`docs/conventions.md`](docs/conventions.md): the code conventions.
- [`GLOSSARY.md`](GLOSSARY.md): the terms of the whole repository.
