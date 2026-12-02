# Workshop

One monorepo of agent-built projects on one stack: Effect 4 on Node.js and Cloudflare Workers, built with Vite+ and run by [Turborepo](https://turborepo.dev). Every project owns one folder under [`projects/`](projects/); everything outside the project folders is shared and names no project. [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the projects and their glossaries.

## Layout

```
projects/<project>/  one project: apps/, packages/, docs/ (adr/ and its documents),
                     AGENTS.md, GLOSSARY.md, README.md, .agents/ (its skills and rules)
packages/            the shared packages: typescript-config, oxlint-config, architecture-lint,
                     effect-kit, test-kit, workspace-checks
apps/docs/           the docs shell: one site that serves each project's docs at /<project>/
docs/                the repository-wide decisions (adr/), the agents' setup (agents/) and the
                     shared code conventions (conventions.md)
GLOSSARY.md          the repository-wide terms; GLOSSARY-MAP.md indexes every context's glossary
.agents/ .claude/ .codex/ .github/ scripts/
```

A package is shared only when it is stack-level or used by at least two projects; a shared package depends on no project, and a project reaches another only through a package dependency its manifest declares. Outside a project's folder, its name appears only where something consumes it: [`@microeinhundert/workspace-checks`](packages/workspace-checks/README.md) checks this, with every allowed place listed and its reason. The decision is [ADR 0015](docs/adr/0015-one-monorepo-of-projects.md).

## Adding a project

1. Create `projects/<project>/` (a short, kebab-case name) with its `README.md` and `AGENTS.md` (and a `CLAUDE.md` symlink to it), and list its `GLOSSARY.md` in `GLOSSARY-MAP.md` once it has one.
2. Put its workspaces in `projects/<project>/apps/` and `projects/<project>/packages/`, named `@microeinhundert/<project>-<name>`, then run `npm install`. The workspace globs, Turborepo and CI pick them up without a change.
3. Give it docs, if it has any, as a docs contribution in `projects/<project>/apps/docs/` ([`apps/docs/README.md`](apps/docs/README.md)); the docs site serves it at `/<project>/`.
4. Give its releases and deployments workflows of their own, named after it (`.github/workflows/<project>*.yml`), and tag its releases `<project>@x.y.z`.

## Development

The repository is one npm workspace (`apps/*`, `packages/*`, `projects/*/apps/*`, `projects/*/packages/*`); Turborepo runs their tasks ([`turbo.json`](turbo.json) and each package's `turbo.json`):

```sh
npm ci                # install every package; patches TypeScript for Effect and generates the CSS-module typings
npm run check         # format check, lint and type check, every test suite, the hook settings, then package boundaries
npm run build         # build every workspace
npm run watch         # rerun format check, lint and tests for the files you change
npm run test:coverage # every package's tests with coverage, failing below 90% of the lines, branches or functions of its source
npm run fmt           # format every package and the files the root owns
```

- Git worktrees of this repository share the main checkout's Turborepo cache.
- A git worktree needs its own `npm ci`: without its own `node_modules`, Node resolves every `@microeinhundert/*` package to the main checkout's, so the worktree's apps run the main checkout's packages. The `workspace-links` Policy of `harness.config.ts` warns about it at session start.
- There is no root `tsconfig.json`. Packages import their own modules through Node subpath imports (such as `#src/*` and `#tests/*`) instead of `paths`, so a package's imports resolve the same wherever another package type-checks them.
- Inside a package's directory, `npx turbo run <task>` runs only that package's tasks (and what they depend on); from the root, `--filter=<package name>` selects packages. `npx turbo run <tasks> --affected` runs only the tasks whose inputs differ from `main`; `--dry` and `--summarize` show what would run and why a task missed the cache.
- The browser suites (the docs shell's and each docs contribution's, the UI kit's) launch the Chromium build the pinned Playwright wants, in `$PLAYWRIGHT_BROWSERS_PATH`; `npx playwright install --dry-run chromium` names its revision. Where an older build is preinstalled and the download is blocked (a cloud session ships `chromium_headless_shell-1243` in `/opt/pw-browsers`), every browser case fails with `browserType.launch: Executable doesn't exist at …/chromium_headless_shell-1255/…`. Point Playwright at a folder of links that gives the installed builds the wanted names, without writing into the shared folder:

  ```sh
  links="${TMPDIR:-/tmp}/pw-browsers"; mkdir -p "$links"
  for build in /opt/pw-browsers/*; do ln -sfn "$build" "$links/${build##*/}"; done
  ln -sfn /opt/pw-browsers/chromium_headless_shell-1243 "$links/chromium_headless_shell-1255"
  ln -sfn /opt/pw-browsers/chromium-1243 "$links/chromium-1255"
  PLAYWRIGHT_BROWSERS_PATH="$links" npx turbo run test
  ```

  Turborepo passes `PLAYWRIGHT_BROWSERS_PATH` through to every task. A package that records video also needs Playwright's ffmpeg build, linked the same way (`ffmpeg-1011` as `ffmpeg-1013`); its README says so.

- The agent instructions are [`AGENTS.md`](AGENTS.md); every TypeScript package follows [`docs/conventions.md`](docs/conventions.md).

## CI/CD

The GitHub Actions workflows in [`.github/workflows/`](.github/workflows/) explain themselves in their comments. They run only for `main`: CI on every push to it, the audit on its weekly schedule and releases for tags on it; pull requests and other branches run nothing automatically. CI runs the gates of every workspace and names no project; a project's own checks, releases and deployments are workflows named after it.
