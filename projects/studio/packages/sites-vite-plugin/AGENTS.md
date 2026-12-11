# studio-sites-vite-plugin: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

## Provenance

The behaviour follows the official ChatGPT Sites plugin `openai-curated-remote/sites` version `1.1.7` (`skills/sites/templates/vinext-starter/scripts/vite/sites-vite-plugin.ts`, itself from `@openai/sites-vite-plugin` 0.2.0, openai/sites#9), MIT-licensed by OpenAI; `LICENSE` keeps that notice. It differs from the original in two places: it has no `mockAuth` option (it always emulates sign-in in development) and it does not copy a `drizzle/` folder (it has none to copy). When a newer release changes the sign-in contract, update the modules and their tests.
