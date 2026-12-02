# Studio

FLUX Person Compose Studio: a ChatGPT site, deployed as a Cloudflare Worker, that composes a person into a scene with FLUX, and the ChatGPT plugin that drives it.

## Workspaces

- [`apps/site`](apps/site/README.md): the Site, `@microeinhundert/studio-site`.
- [`apps/plugin`](apps/plugin/): the ChatGPT plugin, `@microeinhundert/studio-plugin`.
- [`apps/browser-tests`](apps/browser-tests/README.md): the CLI that runs the Site against a fake BFL, `@microeinhundert/studio-browser-tests`.
- [`packages/`](packages/): the Studio's own packages, each `@microeinhundert/studio-<name>`: `ui`, `icons`, `image-search`, `vite-plugins`, `sites-vite-plugin`, `sites-checkout`, `plugin-cli` and `lint-rules`.
