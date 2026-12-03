# @microeinhundert/harness-kit

Guardrails for coding agents, written as one TypeScript configuration and run as [Claude Code hooks](https://docs.claude.com/en/docs/claude-code/hooks). Each Policy decides about a tool call before or after it runs: it lets it pass, asks you, or refuses it and tells the agent what to do instead.

```text
`kubectl delete pod web-1` is refused: `delete` is on the deny list of the kubectl command table.
Fix: Do not run it; if it is needed, ask the developer to run it by hand.
```

**[Read the documentation](https://microeinhundert.github.io/workshop/harness-kit/)**

## Requirements

- Node.js 26 or newer, on macOS or Linux
- Claude Code
- npm, pnpm or bun

## Install

```sh
npm install --save-dev @microeinhundert/harness-kit
```

## Quick start

1. Create `harness.config.ts` at the root of the repository:

   ```ts
   import { defineConfig, GIT_CONVENTIONS } from '@microeinhundert/harness-kit';

   export default defineConfig({
     policies: [
       ...GIT_CONVENTIONS,
       {
         id: 'kubectl',
         options: {
           preset: 'kubectl',
           production: ['^prod-'],
         },
         use: 'command-policy',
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

The [quick start](https://microeinhundert.github.io/workshop/harness-kit/docs/getting-started/quick-start) walks through it, and the [built-in Policies](https://microeinhundert.github.io/workshop/harness-kit/docs/policies) list everything a configuration can turn on.

## License

MIT. The license text ships with the package, in `LICENSE`.
