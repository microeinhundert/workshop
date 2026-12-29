# @microeinhundert/harness-kit

This package is a kit of guardrails for coding agents. You write one TypeScript configuration, and one command line, `harness-kit`, applies it to Claude Code. The package is published to npm.

- It writes Claude Code's own permission rules and sandbox into the settings of the project.
- Its Policies run as Claude Code hooks and add what Claude Code cannot do alone: checks when a session starts, formatting after an edit, and checks that continue a turn until the work is tested, committed and handed off.

[`GLOSSARY.md`](../../GLOSSARY.md) explains the terms.

## Usage

[`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md) has the installation and the first steps. npm shows that file as the page of the package.

## Documentation

The [documentation site](https://microeinhundert.com/harness-kit/) has the guides, the recipes and the reference. The reference lists every command, configuration key, preset, protocol operation and built-in Policy. The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) explains the first steps.

## Development

`npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build `dist/` if it is missing or old. `npm run test:models` checks the TLA+ models, which `npm run test` leaves out. Contributors read [`AGENTS.md`](AGENTS.md).

## License

[MIT](LICENSE). The license does not cover the rest of this repository.
