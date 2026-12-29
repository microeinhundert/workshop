# @microeinhundert/harness-kit

Guardrails for coding agents, written as one TypeScript configuration. It writes [Claude Code's own permission rules](https://docs.claude.com/en/docs/claude-code/settings#permission-settings) and sandbox into the project's settings, and runs [Claude Code hooks](https://docs.claude.com/en/docs/claude-code/hooks) for what Claude Code cannot do alone: checks at a session start, formatting after an edit, and checks that keep a turn going until the work is tested, committed and handed off.

```text
`npm run lint` failed (exit 1). Fix these issues:

src/app.ts:12:7  error  'user' is assigned a value but never used  no-unused-vars

The full output is in /work/app/.git/harness-kit/<session>/stop-output/lint.log.
Fix: Fix these issues, then end the turn again; `npm run lint` in /work/app checks them.
```

## Usage

You need Node.js 26 or newer on macOS or Linux, Claude Code, and a project that uses npm, pnpm or bun.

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

2. Check it. A misspelt option is an error, so a typo never loosens a guardrail:

   ```sh
   npx harness-kit config check
   ```

3. Turn it on. This writes the permission rules and the hook entries into `.claude/settings.json` and leaves every other setting as it was:

   ```sh
   npx harness-kit settings sync
   ```

4. Commit `harness.config.ts` and `.claude/settings.json` together, and add `npx harness-kit settings check` to CI so the two never drift apart.

## Documentation

Read the [documentation](https://microeinhundert.com/harness-kit/). The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) walks through the steps above, and the [built-in Policies](https://microeinhundert.com/harness-kit/docs/policies) list everything a configuration can turn on.

## License

MIT. The license text ships with the package, in `LICENSE`.
