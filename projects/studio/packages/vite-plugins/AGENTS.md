# studio-vite-plugins: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

- `studioAssetsPlugin` builds with `studioBuildPreset`, so it stays its own export, listed beside the preset in the Worker's config.
- The browser build uses `base: './'`, so the chunks a dynamic `import()` preloads resolve against the importing chunk under `/assets/`, and `configFile: false`, so the Worker's plugins never apply to browser code.
- The plugins that set defines share `configDefines` (`src/app/vite/config-defines.ts`), which encodes them as JSON literals.
- The package does not use `@microeinhundert/test-kit`, since Turborepo's boundaries keep `config` packages from depending on a `library`; its own test helpers live in `tests/helpers/`.
