# @microeinhundert/harness-kit

This package is a kit of guardrails for coding agents. You write one TypeScript configuration, and one command line, `harness-kit`, applies it to Claude Code. The package is published to npm.

- It writes Claude Code's own permission rules and sandbox into the settings of the project.
- Its Policies run as Claude Code hooks and add what Claude Code cannot do alone: checks when a session starts, formatting after an edit, and checks that continue a turn until the work is tested, committed and handed off.

[`GLOSSARY.md`](../../GLOSSARY.md) explains the terms.

## Usage

You need Node.js 26 or newer on macOS or Linux, Claude Code, and npm, pnpm or bun. Install the package as a development dependency:

```sh
npm install --save-dev @microeinhundert/harness-kit
```

Write `harness.config.ts` at the root of the repository:

```ts
import { defineConfig, GIT_SAFETY, KUBECTL_READ_ONLY } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, ...KUBECTL_READ_ONLY],
  },
  policies: [
    {
      id: 'format',
      options: {
        formatters: [{ glob: '**/*.ts', preset: 'prettier' }],
      },
      use: 'format-on-edit',
    },
  ],
});
```

Check the configuration. Then write the permission rules and the hook entries into `.claude/settings.json`:

```sh
npx harness-kit config check
npx harness-kit settings sync
```

Commit both files. Run `npx harness-kit settings check` in CI, so that the two files always agree.

To test a changed configuration before you use it, name it with `--config`. It can be in any folder. The check treats it as if it already replaced the configuration of your hooks:

```sh
npx harness-kit config check --config drafts/harness.config.ts
```

## Documentation

The [documentation site](https://microeinhundert.com/harness-kit/) has the guides, the recipes and the reference. The reference lists every command, configuration key, preset, protocol operation and built-in Policy. The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) explains the steps above.

## Development

`npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build `dist/` if it is missing or old. `npm run test:models` checks the TLA+ models, which `npm run test` leaves out. npm shows [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md), not this file. Contributors read [`AGENTS.md`](AGENTS.md).

## License

[MIT](LICENSE). The license does not cover the rest of this repository.
