# Sites Vite plugin provenance

- Source: the official ChatGPT Sites plugin `openai-curated-remote/sites` version `1.1.7`, file `skills/sites/templates/vinext-starter/scripts/vite/sites-vite-plugin.ts` with its `sites-vite-plugin.LICENSE`. That file is itself vendored from `@openai/sites-vite-plugin` 0.2.0 (openai/sites#9).
- License: MIT (OpenAI). Keep `sites-vite-plugin.LICENSE` next to the source in every copy.
- Registered in `vite.config.ts` as `sites()`. It emulates ChatGPT sign-in for loopback requests during `vp dev` (`/signin-with-chatgpt`, `/signout-with-chatgpt`, the `oai-authenticated-user-*` headers) and copies `.openai/hosting.json` into `dist/.openai/` after `vp build`.

## Intentional deviations

One. `sites-vite-plugin.ts` adds `?? "/"` to the request path read in the dev-server auth middleware (`(request.url ?? "/").split("?")[0] ?? "/"`), because the project type-checks with `noUncheckedIndexedAccess`; `split` always yields a first element, so behavior is unchanged. Otherwise both files are byte-identical to the source above. They keep upstream formatting and are excluded from this project's format and lint checks.

## Updating

Copy both files from a newer Sites plugin release, compare the diff, and update the version recorded here.
