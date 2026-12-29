# @microeinhundert/workspace-checks

This package is a configurable kit of checks for a whole monorepo with npm workspaces. One configuration, `workspace-checks.config.ts`, lists the Checks that you want. One command, `workspace-checks`, runs them and compares the result with a baseline of known Violations. The package is published to npm.

- The built-in Checks cover:
  - the place and the name of each workspace, and the dependencies between workspaces;
  - where the name of a project can appear, retired names, and the files that each project owns;
  - Markdown links, equal MCP configurations, and the vite-plus pins.
- You write your own Checks with the same library and put them beside the built-in ones.
- The only runtime dependencies are `effect` and `@effect/platform-node`.

## Usage

You need Node.js 26 or newer on macOS or Linux, git, and a repository whose root `package.json` declares npm-style `workspaces`. Install the package as a development dependency:

```sh
npm install --save-dev @microeinhundert/workspace-checks
```

Create `workspace-checks.config.ts` at the root of the repository. This example uses four built-in Checks. Its monorepo has shared workspaces in `apps/` and `packages/`, named `@acme/<name>`. Its projects are in `projects/<project>/`, with workspaces named `@acme/<project>-<name>`:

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

Check the configuration, record what the repository already violates, and run the Checks:

```sh
npx workspace-checks config check
npx workspace-checks baseline sync
npx workspace-checks check
```

A misspelt key or option is an error, so a typing mistake never turns a Check off. Commit `workspace-checks.config.ts` and `workspace-checks.baseline.json`, and run `npx workspace-checks check` in CI. It fails on:

- a Violation that the baseline does not record;
- a recorded Violation that no longer occurs.

For a script, use `npx workspace-checks check --json`. It prints the result as one JSON value on standard output. If the check fails, it also prints a summary of one line on standard error.

## Documentation

The [documentation site](https://microeinhundert.com/workspace-checks/) has the guides and the reference. The guides cover the configuration, the baseline, the built-in Checks, your own Checks, and the exit codes. The reference lists every command, configuration key and built-in Check.

## Development

`npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build `dist/` if it is missing or old. npm shows [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md), not this file. Contributors read [`AGENTS.md`](AGENTS.md).

## License

[MIT](LICENSE). The license does not cover the rest of this repository.
