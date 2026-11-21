# @studio/sites-vite-plugin

The official ChatGPT Sites Vite plugin, vendored verbatim. The package carries the Turborepo tag `config`.

| Export                       | Module                     | What it is                                                                                                                                                                                                             |
| ---------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@studio/sites-vite-plugin` | `src/sites-vite-plugin.ts` | `sites()`: emulates ChatGPT sign-in for loopback requests during `vp dev` (`/signin-with-chatgpt`, `/signout-with-chatgpt`, the `oai-authenticated-user-*` headers) and copies `.openai/hosting.json` into `dist/.openai/` after `vp build`. |

The Site registers it in `apps/site/vite.config.ts`. `vite` is a peer dependency, pinned to the workspace's Vite+ core (`npm:@voidzero-dev/vite-plus-core@8.3.8000`): the plugin uses the Vite of the project that loads it.

## Provenance

- Source: the official ChatGPT Sites plugin `openai-curated-remote/sites` version `1.1.7`, file `skills/sites/templates/vinext-starter/scripts/vite/sites-vite-plugin.ts` with its `sites-vite-plugin.LICENSE`. That file is itself vendored from `@openai/sites-vite-plugin` 0.2.0 (openai/sites#9).
- License: MIT (OpenAI). Keep `src/sites-vite-plugin.LICENSE` next to the source in every copy.

## Intentional deviations

One. `src/sites-vite-plugin.ts` adds `?? "/"` to the request path read in the dev-server auth middleware (`(request.url ?? "/").split("?")[0] ?? "/"`), because the Site type-checks it with `noUncheckedIndexedAccess`; `split` always yields a first element, so behavior is unchanged. Otherwise both files are byte-identical to the source above. They keep upstream formatting, so the package has no format or lint task; the Site's type check covers the module through `vite.config.ts`.

## Updating

Copy both files from a newer Sites plugin release into `src/`, compare the diff, and update the version recorded here.
