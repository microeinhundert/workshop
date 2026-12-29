# @microeinhundert/harness-kit

This package is a kit of guardrails for coding agents. You write one TypeScript configuration, and one command line applies it to Claude Code.

- It writes [Claude Code's own permission rules](https://docs.claude.com/en/docs/claude-code/settings#permission-settings) and sandbox into the settings of the project.
- It runs [Claude Code hooks](https://docs.claude.com/en/docs/claude-code/hooks) for what Claude Code cannot do alone: checks when a session starts, formatting after an edit, and checks that continue a turn until the work is tested, committed and handed off.

For example, this check stops the agent from ending its turn while the lint fails:

```text
`npm run lint` failed (exit 1). Fix these issues:

src/app.ts:12:7  error  'user' is assigned a value but never used  no-unused-vars

The full output is in /work/app/.git/harness-kit/<session>/stop-output/lint.log.
Fix: Fix these issues, then end the turn again; `npm run lint` in /work/app checks them.
```

## Usage

You need Node.js 26 or newer on macOS or Linux, Claude Code, and a project that uses npm, pnpm or bun. Install the package as a development dependency:

```sh
npm install --save-dev @microeinhundert/harness-kit@2.0.0
```

1. Create `harness.config.ts` at the root of the repository:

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

   The `package.json` of the project needs `"type": "module"`. If it has another type, run `npm pkg set type=module` first, or write the configuration as JSON in `harness.config.json`.

2. Turn it on. This command writes the permission rules and the hook entries into `.claude/settings.json`. It keeps your other settings:

   ```sh
   npx harness-kit settings sync
   ```

3. Check the result. A misspelt option is an error, so a typing mistake never weakens a guardrail:

   ```sh
   npx harness-kit config check
   ```

4. Commit `harness.config.ts` and `.claude/settings.json` together. Run `npx harness-kit settings check` in CI, so that the two files always agree.

## Documentation

The [documentation site](https://microeinhundert.com/harness-kit/) has the guides and the reference. The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) explains the steps above. The [built-in Policies](https://microeinhundert.com/harness-kit/docs/policies) list everything that a configuration can turn on.

## License

MIT. The package contains the text of the license in `LICENSE`.
