# Workshop

One monorepo of agent-built projects on one stack: Effect 4 on Node.js and Cloudflare Workers, built with Vite+ and run by [Turborepo](https://turborepo.dev). Every project owns one folder under [`projects/`](projects/); everything outside the project folders is shared and names no project. [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects and their glossaries.

## Layout

```
projects/<project>/  one project: apps/, packages/, docs/ (adr/ and its documents),
                     AGENTS.md, GLOSSARY.md, README.md, .agents/ (its skills and rules)
packages/            the shared packages: typescript-config, oxlint-config, architecture-lint,
                     effect-kit, git, kit-foundation, test-kit, workspace-checks,
                     repository-checks
apps/docs/           the docs shell: one site that serves each project's docs at /<project>/
docs/                the repository-wide decisions (adr/), the agents' setup (agents/) and the
                     shared code conventions (conventions.md)
GLOSSARY.md          the repository-wide terms; GLOSSARY-MAP.md indexes every context's glossary
.agents/ .claude/ .codex/ .github/ scripts/
```

A package is shared only when it is stack-level or used by at least two projects; a shared package depends on no project's private package (a project's published package it may use as any npm package, [ADR 0031](docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md)), and a project reaches another only through a package dependency its manifest declares. Outside a project's folder, its name appears only where something consumes it: [`@microeinhundert/workspace-checks`](packages/workspace-checks/README.md) checks this, with every allowed place listed and its reason. The decision is [ADR 0015](docs/adr/0015-one-monorepo-of-projects.md).

## Adding a project

1. Create `projects/<project>/` (a short, kebab-case name) with its `README.md` and `AGENTS.md` (and a `CLAUDE.md` symlink to it), and list its `GLOSSARY.md` in `GLOSSARY-MAP.md` once it has one.
2. Put its workspaces in `projects/<project>/apps/` and `projects/<project>/packages/`, named `@microeinhundert/<project>-<name>`, then run `npm install`. The workspace globs, Turborepo and CI pick them up without a change.
3. Give it docs, if it has any, as a docs contribution in `projects/<project>/apps/docs/` ([`apps/docs/README.md`](apps/docs/README.md)); the docs site serves it at `/<project>/`.
4. Give its releases and deployments workflows of their own, named after it (`.github/workflows/<project>*.yml`), and tag its releases `<project>@x.y.z`.

## Development

The repository is one npm workspace (`apps/*`, `packages/*`, `projects/*/apps/*`, `projects/*/packages/*`); Turborepo runs their tasks ([`turbo.json`](turbo.json) and each package's `turbo.json`):

```sh
npm ci                 # install every package; patches TypeScript for Effect and generates the CSS-module typings
npm run check          # format check, lint and type check, every test suite, the hook settings, then package boundaries
npm run build          # build every workspace
npm run watch          # rerun format check, lint and tests for the files you change
npm run test:coverage  # every package's tests with coverage, failing below 90% of the lines, branches or functions of its source
npm run fmt            # format every package and the files the root owns
npm run lint:workflows # lint the GitHub workflows as CI does: actionlint with shellcheck (Docker, or both on the PATH)
```

- Git worktrees of this repository share the main checkout's Turborepo cache.
- Turborepo runs one task per logical processor (`"concurrency": "100%"` in `turbo.json`, where its default is 10): the type checks of the largest apps take 3 to 4 GB of memory each, and ten tasks at once overran the 15 GB of a 4-core cloud session. A task that ends with `exited (137)` and a bare `Killed` line was killed by the kernel for lack of memory, not failed: stop what else holds memory (a leftover `vp dev` server, another agent's test run) and rerun it, or pass `--concurrency=2`.
- A git worktree needs its own `npm ci`: without its own `node_modules`, Node resolves every `@microeinhundert/*` package to the main checkout's, so the worktree's apps run the main checkout's packages. The `workspace-links` Policy of `harness.config.ts` warns about it at session start.
- There is no root `tsconfig.json`. Packages import their own modules through Node subpath imports (such as `#src/*` and `#tests/*`) instead of `paths`, so a package's imports resolve the same wherever another package type-checks them.
- Inside a package's directory, `npx turbo run <task>` runs only that package's tasks (and what they depend on); from the root, `--filter=<package name>` selects packages. `npx turbo run <tasks> --affected` runs only the tasks whose inputs differ from `main`; `--dry` and `--summarize` show what would run and why a task missed the cache.
- The browser suites (the docs shell's and each docs contribution's, the UI kit's) launch Chromium as the pinned Playwright does, from `$PLAYWRIGHT_BROWSERS_PATH`: its headless shell, which `npx playwright install --only-shell chromium` installs (as CI does), or its full build where that one is installed; `npx playwright install --dry-run chromium` names their revision. Where neither build of that revision is installed, they launch the newest Chromium build installed beside it instead, so a cloud session, which ships an older build (`chromium-1243` in `/opt/pw-browsers`) and blocks the download, runs them as it is. Where no Chromium build is installed at all, every browser case fails with `browserType.launch: Executable doesn't exist at …`: install it with `npx playwright install --only-shell chromium`. A suite that runs under Playwright's own test runner needs the pinned builds; its README says how to link them.

- The agent instructions are [`AGENTS.md`](AGENTS.md); every TypeScript package follows [`docs/conventions.md`](docs/conventions.md).

## CI/CD

The GitHub Actions workflows in [`.github/workflows/`](.github/workflows/) explain themselves in their comments. CI runs on every push to `main` and on every pull request; the audit runs on its weekly schedule and releases for tags on `main`. A pull request also runs the repository-wide check of the release tooling's metadata (its changesets and what each release target is fed by), a project's workflow named after it, and the owner-approval check, which fails a pull request that changes a protected path until the owner sets the `owner-approved` label. On this private repository a check cannot be required, so the agent's merge gate ([`@microeinhundert/agent-kit`](packages/agent-kit/README.md)) reads the checks and refuses a pull request with a missing, running or failed one. CI runs the gates of every workspace and names no project; a project's own checks, releases and deployments are workflows named after it. `npm run lint:workflows` lints them locally as CI's "Workflows" job does, with actionlint and the shellcheck it runs on every `run:` script; it fails when either is not installed, since actionlint alone skips shellcheck without saying so.
