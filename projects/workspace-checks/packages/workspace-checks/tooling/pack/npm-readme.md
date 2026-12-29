# @microeinhundert/workspace-checks

This package is a configurable kit of checks for a whole monorepo with npm workspaces. You write one TypeScript configuration, and one command runs the Checks. Each Check reports its Violations with a fix. A baseline records the Violations that the repository already has, so the command fails only on a change.

- The built-in Checks cover:
  - the place and the name of each workspace, and the dependencies between workspaces;
  - where the name of a project can appear, retired names, and the files that each project owns;
  - Markdown links.
- The only runtime dependencies are `effect` and `@effect/platform-node`.

## Usage

You need Node.js 26 or newer on macOS or Linux, git, and a repository whose root `package.json` declares npm-style `workspaces`. Install the package as a development dependency:

```sh
npm install --save-dev @microeinhundert/workspace-checks
```

1. Create `workspace-checks.config.ts` at the root of the repository:

   ```ts
   import { defineConfig } from '@microeinhundert/workspace-checks';

   export default defineConfig({
     checks: [
       { id: 'location', use: 'location' },
       { id: 'name', use: 'name' },
       { id: 'dependency', use: 'dependency' },
       { id: 'broken-link', use: 'broken-link' },
     ],
     layout: {
       projects: { folder: 'projects', globs: ['apps/*', 'packages/*'] },
       shared: ['apps/*', 'packages/*'],
     },
     naming: { scope: '@acme/' },
   });
   ```

2. Check it. A misspelt key or option is an error, so a typing mistake never turns a Check off:

   ```sh
   npx workspace-checks config check
   ```

3. Record what the repository already violates:

   ```sh
   npx workspace-checks baseline sync
   ```

4. Commit `workspace-checks.config.ts` and `workspace-checks.baseline.json`. Run `npx workspace-checks check` in CI.

For a script, use `npx workspace-checks check --json`. It prints the result as one JSON value on standard output. If the check fails, it also prints a summary of one line on standard error.

## Documentation

The [documentation site](https://microeinhundert.com/workspace-checks/) has the guides and the reference: the built-in Checks, the configuration, the command line with its exit codes, and how to write your own Checks.

## License

MIT. The package contains the text of the license in `LICENSE`.
