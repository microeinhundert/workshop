# @microeinhundert/harness-kit

Guardrails for coding agents, written as one TypeScript configuration and run as [Claude Code hooks](https://docs.claude.com/en/docs/claude-code/hooks). Each Policy decides about a tool call before or after it runs, or about a stop: it lets it pass, adds context, or refuses it and tells the agent what to do instead. It reads no Bash command: which commands run is left to Claude Code's own permissions.

```text
`npm run lint` failed (exit 1). Fix these issues:

src/login.ts:3:7 error 'user' is assigned a value but never used

Fix: Fix these issues, then end the turn again; `npm run lint` in /work/app checks them.
```

## Usage

You need Node.js 26 or newer on macOS or Linux, Claude Code, and a project that uses npm, pnpm or bun.

```sh
npm install --save-dev @microeinhundert/harness-kit
```

1. Create `harness.config.ts` at the root of the repository:

   ```ts
   import { defineConfig } from '@microeinhundert/harness-kit';

   export default defineConfig({
     policies: [
       {
         id: 'lint',
         options: {
           run: 'npm run lint',
           whenChanged: ['src/**'],
         },
         use: 'stop-command',
       },
     ],
   });
   ```

2. Check it. A misspelt option is an error, so a typo never loosens a guardrail:

   ```sh
   npx harness-kit config check
   ```

3. Turn the hooks on. This writes the hook entries into `.claude/settings.json` and leaves every other setting as it was:

   ```sh
   npx harness-kit settings sync
   ```

4. Commit `harness.config.ts` and `.claude/settings.json` together, and add `npx harness-kit settings check` to CI so the two never drift apart.

## Documentation

Read the [documentation](https://microeinhundert.com/harness-kit/). The [quick start](https://microeinhundert.com/harness-kit/docs/getting-started/quick-start) walks through the steps above, and the [built-in Policies](https://microeinhundert.com/harness-kit/docs/policies) list everything a configuration can turn on.

## License

MIT. The license text ships with the package, in `LICENSE`.
