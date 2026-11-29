# @studio/sites-vite-plugin

The ChatGPT Sites Vite plugin, rebuilt on Effect: emulated ChatGPT sign-in for loopback requests during development and the hosting manifest in the build output. The package carries the Turborepo tag `config`.

## Exports

| Export                      | Module             | What it is                                                                                                                                                                                        |
| --------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@studio/sites-vite-plugin` | `src/app/sites.ts` | `sites()`: two Vite plugins, `sites-local-sign-in` for `vp dev` (`src/app/vite/local-sign-in-plugin.ts`) and `sites-hosting-manifest` for `vp build` (`src/app/vite/hosting-manifest-plugin.ts`). |

The Site registers it in `apps/site/vite.config.ts` (outside Vitest).

## Local sign-in

In `vp dev`, a middleware emulates the sign-in the Sites platform provides in production. `src/features/sign-in/lib/local-sign-in.ts` decides, for every request, whether the server forwards it to the application with edited headers or answers it itself (`SignInOutcome` in `src/features/sign-in/model/sign-in-outcome.ts`); `src/features/sign-in/api/node-request.ts` applies that outcome to Vite's Node request. The sign-in and sign-out cookies are written once, when the server starts (`SignInServer` in `src/features/sign-in/lib/sign-in-server.ts`), so deciding a request cannot fail; a server whose cookies cannot be written does not start.

- Identity headers a client sends (`oai-authenticated-user-*`) are always dropped.
- Only a request from this machine (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`) to a loopback host (`localhost`, `127.0.0.1`, `::1`) that addresses that host, not an absolute URL of another origin, may sign in (`src/features/sign-in/model/site-request.ts`); any other request to a sign-in path gets `403`, and any other request reaches the application signed out (`src/features/sign-in/lib/local-sign-in.ts`).
- `GET /signin-with-chatgpt` sets the `__sites_local_auth` cookie and `GET` or `POST /signout-with-chatgpt` expires it (`src/features/sign-in/lib/sign-in-exchange.ts`, `src/features/sign-in/lib/sign-in-cookie.ts`). Both redirect (`303` after a `POST`, `302` otherwise) to `return_to` when it stays on this origin and names no sign-in path, to `/` otherwise (`src/features/sign-in/lib/return-path.ts`). Requests from another origin or site get `403`, prefetches `204`, other methods `405` with `Allow`.
- From this machine, `/callback` gets `501`: only the Sites platform completes a real sign-in.
- The application never sees the sign-in cookie. While the browser holds exactly one with the value `1`, the application also receives the local account's identity headers (`local_seedy`, `seedy@sites.test`, `Seedy`; `src/features/sign-in/model/local-account.ts`).

## Hosting manifest

After `vp build`, `copyHostingManifest` replaces `dist/.openai/` with a copy of `.openai/hosting.json`, where the Sites platform reads it.

## Provenance

The behaviour follows the official ChatGPT Sites plugin `openai-curated-remote/sites` version `1.1.7` (`skills/sites/templates/vinext-starter/scripts/vite/sites-vite-plugin.ts`, itself from `@openai/sites-vite-plugin` 0.2.0, openai/sites#9), MIT-licensed by OpenAI; `LICENSE` keeps that notice. It differs from the original in two places: it has no `mockAuth` option (the Site always emulates sign-in in development) and it does not copy a `drizzle/` folder (the Site has none). When a newer release changes the sign-in contract, update the modules above and their tests in `tests/`.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`. `vite.config.ts` lifts the rules that assume an application runtime for `src/**` (a Vite plugin runs its own effects), and the mutation rules for `src/features/sign-in/api/node-request.ts`, which must edit the Node request Vite hands to the next middleware. Tests mirror `src/` in `tests/`, which the Site's `tests/tooling/test-layout.test.ts` checks; `tests/app/vite/local-sign-in-plugin.test.ts` drives a real Vite development server.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
npm test             # every suite
```
