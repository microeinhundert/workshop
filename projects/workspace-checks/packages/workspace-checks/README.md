# @microeinhundert/workspace-checks

This package is a configurable kit of checks for a whole monorepo with npm workspaces. One configuration, `workspace-checks.config.ts`, lists the Checks that you want. One command, `workspace-checks`, runs them and compares the result with a baseline of known Violations. The package is published to npm.

- The built-in Checks cover:
  - the place and the name of each workspace, and the dependencies between workspaces;
  - where the name of a project can appear, retired names, and the files that each project owns;
  - Markdown links, unused exports, equal MCP configurations, and the vite-plus pins.
- You write your own Checks with the same library and put them beside the built-in ones.
- The only runtime dependencies are `effect` and `@effect/platform-node`.

## Usage

[`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) has the installation and the first steps. npm shows that file as the page of the package.

## Documentation

The [documentation site](https://microeinhundert.com/workspace-checks/) has the guides and the reference. The guides cover the configuration, the baseline, the built-in Checks, your own Checks, and the exit codes. The reference lists every command, configuration key and built-in Check.

## Development

`npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build `dist/` if it is missing or old. Contributors read [`AGENTS.md`](AGENTS.md).

## License

[MIT](LICENSE). The license does not cover the rest of this repository.
