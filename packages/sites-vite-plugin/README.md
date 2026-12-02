# @microeinhundert/studio-sites-vite-plugin

The ChatGPT Sites Vite plugin, rebuilt on Effect: emulated ChatGPT sign-in for loopback requests during development and the hosting manifest in the build output.

## Local sign-in

In `vp dev`, a middleware emulates the sign-in the Sites platform provides in production:

- Identity headers a client sends (`oai-authenticated-user-*`) are always dropped.
- Only a request from this machine to a loopback host that addresses that host may sign in; any other request to a sign-in path gets `403`, and any other request reaches the application signed out.
- `GET /signin-with-chatgpt` signs in and `GET` or `POST /signout-with-chatgpt` signs out; both redirect to `return_to` when it stays on this origin.
- From this machine, `/callback` gets `501`: only the Sites platform completes a real sign-in.
- The application never sees the sign-in cookie; while the browser is signed in, it receives the local account's identity headers instead.

## Provenance

The behaviour follows the official ChatGPT Sites plugin `openai-curated-remote/sites` version `1.1.7` (`skills/sites/templates/vinext-starter/scripts/vite/sites-vite-plugin.ts`, itself from `@openai/sites-vite-plugin` 0.2.0, openai/sites#9), MIT-licensed by OpenAI; `LICENSE` keeps that notice. It differs from the original in two places: it has no `mockAuth` option (the Site always emulates sign-in in development) and it does not copy a `drizzle/` folder (the Site has none). When a newer release changes the sign-in contract, update the modules and their tests.
