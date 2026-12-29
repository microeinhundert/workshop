# @microeinhundert/harness-kit

A configurable kit of guardrails for coding agents, written as one TypeScript configuration and run as Claude Code hooks by one command line, `harness-kit`. It writes Claude Code's own permission rules and sandbox into the project's settings, and its Policies add what Claude Code cannot do alone: checks at a session start, formatting after an edit, and checks that keep a turn going until the work is tested, committed and handed off. The kit is published to the npm registry under the MIT license; the terms it uses are in the project's [`GLOSSARY.md`](../../GLOSSARY.md).

## Usage

Install it as a development dependency (Node.js 26 or newer, macOS or Linux, Claude Code, and npm, pnpm or bun):

```sh
npm install --save-dev @microeinhundert/harness-kit@2.0.0
```

Write `harness.config.ts` at the root of the repository, check it, and write the permission rules and the hook entries into `.claude/settings.json`:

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

```sh
npx harness-kit config check
npx harness-kit settings sync
```

Commit both files, and run `npx harness-kit settings check` in CI so they never drift apart.

To prove a changed configuration before it replaces yours, name it with `--config`, wherever it lies. The check treats it as if it were already in place of the configuration your hooks run:

```sh
npx harness-kit config check --config drafts/harness.config.ts
```

## Documentation

The guides, the recipes and the generated reference of every command, configuration key, preset, protocol operation and built-in Policy are on the [documentation site](https://microeinhundert.com/harness-kit/). The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) walks through the steps above.

## Development

The gates are the workspace's own: `npm run lint`, `npm run typecheck`, `npm run test` and `npm run test:coverage` build `dist/` first when it is missing or stale, and `npm run test:models` runs the TLA+ model checks that `npm run test` leaves out. Contributors read [`AGENTS.md`](AGENTS.md), which also covers the docs of each slice and how the kit is released. The package's npm page shows [`tooling/pack/npm-readme.md`](tooling/pack/npm-readme.md), not this file.

## License

[MIT](LICENSE). The rest of this repository is not covered by it.
