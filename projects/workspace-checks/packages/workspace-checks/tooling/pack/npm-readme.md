# @microeinhundert/workspace-checks

Whole-repository checks for an npm-workspaces monorepo, written as one TypeScript configuration and run by one command: where each workspace sits and what it is called, which workspaces depend on which, where a project's name may appear, the retired names, each project's own files and the Markdown links. Each Check reports its Violations with a fix, and a baseline of the Violations the repository already has lets the checks pass today and fail on anything new.

The package is public on npm. Its only runtime dependencies are `effect` and `@effect/platform-node`.

## Usage

Requirements: Node.js 26 or newer, on macOS or Linux; git; a repository whose root `package.json` declares npm-style `workspaces`.

```sh
npm install --save-dev @microeinhundert/workspace-checks@0.2.2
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

2. Check it. A misspelt key or option is an error, so a typo never turns a Check off:

   ```sh
   npx workspace-checks config check
   ```

3. Record what the repository already violates:

   ```sh
   npx workspace-checks baseline sync
   ```

4. Commit `workspace-checks.config.ts` and `workspace-checks.baseline.json`, and run `npx workspace-checks check` in CI. A script reads `npx workspace-checks check --json`: the result as one JSON value on standard output, and, when the check fails, its one-line summary on standard error.

## Documentation

**[microeinhundert.com/workspace-checks](https://microeinhundert.com/workspace-checks/)** lists the built-in Checks, the configuration, the command line and its exit codes, and shows how to write a repository's own Checks.

## License

MIT. The license text ships with the package, in `LICENSE`.
