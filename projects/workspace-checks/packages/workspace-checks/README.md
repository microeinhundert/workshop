# @microeinhundert/workspace-checks

A configurable kit of whole-repository checks for an npm-workspaces monorepo: where each workspace sits and what it is called, which workspaces depend on which, where a project's name may appear, the retired names, each project's own files, the Markdown links, the MCP configuration parity and the vite-plus pins. One configuration file, `workspace-checks.config.ts`, places the Checks a repository wants, and one command, `workspace-checks`, runs them and compares what they find with the repository's baseline of known Violations. A repository's own Checks are built with the same library and placed beside the built-in ones.

The package is public and is released to npm from its first release on. Its code names nothing of any repository: the configuration describes the repository it checks. Its only runtime dependencies are `effect` and `@effect/platform-node`.

## Usage

Requirements: Node.js 26 or newer, on macOS or Linux; git; a repository whose root `package.json` declares npm-style `workspaces`.

```sh
npm install --save-dev @microeinhundert/workspace-checks@0.2.2
```

Create `workspace-checks.config.ts` at the root of the repository. This one places four of the built-in Checks for a monorepo with shared workspaces in `apps/` and `packages/` and projects in `projects/<project>/`, whose packages are named `@acme/<name>` and `@acme/<project>-<name>`:

```ts
import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'location', use: 'location' },
    { id: 'name', use: 'name' },
    { id: 'dependency', use: 'dependency' },
    {
      id: 'broken-link',
      options: { skip: ['CHANGELOG.md'] },
      use: 'broken-link',
    },
  ],
  layout: {
    projects: { folder: 'projects', globs: ['apps/*', 'packages/*'] },
    shared: ['apps/*', 'packages/*'],
  },
  naming: { scope: '@acme/' },
});
```

Check the configuration (a misspelt key or option is an error, so a typo never turns a Check off), record what the repository already violates, and run the check in CI:

```sh
npx workspace-checks config check
npx workspace-checks baseline sync
npx workspace-checks check
```

Commit `workspace-checks.config.ts` and `workspace-checks.baseline.json`. `check` fails on a Violation the baseline does not record, and on a recorded one that no longer occurs. A script reads `npx workspace-checks check --json`: the result as one JSON value on standard output, and, when the check fails, its one-line summary on standard error.

## Documentation

The guide is the docs site, **[microeinhundert.com/workspace-checks](https://microeinhundert.com/workspace-checks/)**: getting started, the configuration, the baseline, the built-in Checks, writing your own Checks, the command line with its exit codes, how it differs from the harness kit, and a reference of every command, configuration key and built-in Check.

## Development

The tests import the package by its name, so `npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build it first where its `dist/` is missing or older than its sources. [`AGENTS.md`](AGENTS.md) holds where new code goes, how the repository consumes the package and how it is released.

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
