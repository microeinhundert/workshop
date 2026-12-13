# @microeinhundert/studio-vite-plugins

The Studio's own Vite plugins: CSS module scoping with generated class-name typings, the browser bundle embedded into the Worker as the virtual `studio:assets` module, the start of the Worker's clock, the Effect UI DevTools and the Sentry relay under `vp dev`. Private: it is not published.

## Usage

A build lists `studioBuildPreset` instead of the pieces it stands for:

```ts
import { studioBuildPreset } from '@microeinhundert/studio-vite-plugins/studio-build-preset';

const preset = studioBuildPreset();

export default defineConfig({
  css: preset.css,
  plugins: [...preset.plugins],
});
```

## Reference

- `studioBuildPreset` (`./studio-build-preset`) returns the `css` options (class names scoped as `[local]_[hash:6]`) and the `plugins` every build shares (CSS modules with their typings). Given the options of the clock or of the DevTools, it adds those plugins too; a build that needs neither gives none. Tests that run with the preset's `css` render the class names of the deployed build.
- `studioAssetsPlugin` (`./studio-assets-plugin`) builds the page entries it is given in the browser and embeds the result in the Worker as the virtual `studio:assets` module, so the deployment is one Worker file. The module also exports `widgetScript` and `widgetStylesheet`, the text of a second browser build of the `widget` entry: one script with its dynamic imports inlined and a stylesheet of its own, apart from the pages' files and their version, since the Worker inlines both into the HTML of its MCP Apps resource instead of serving them. The browser build ignores the project's Vite config, so the Worker's plugins never apply to browser code.
- `studioSentryRelay` (`./studio-sentry-relay-plugin`) returns a `plugin` and `workerBindings`. Under `vp dev`, when the environment (the `.env` files or the process) sets both `SENTRY_DSN` and `HTTPS_PROXY` (or `https_proxy`), the plugin serves a relay on `127.0.0.1` that forwards every request to the DSN's origin through that proxy, and `workerBindings()` returns a `SENTRY_DSN` text binding that points the DSN at the relay; otherwise it returns no binding. workerd's `fetch` ignores the proxy variables, so without the relay a Worker behind an HTTPS proxy sends nothing. The relay outlives a restart of the dev server and stops when the server closes. `readEnvironment` replaces how the variables are read, for tests.
- `bundleUnminifiedEntries` (`./browser-bundle`) builds the page entries with the same config, tree-shaking and pure constructors, but unminified, for tooling that reads what the bundle keeps rather than serves it. `lineModules` (`./bundle-modules`) names the module each line of such a chunk starts in, by its source map.

## Development

Notes on the browser build and the tests are in [`AGENTS.md`](AGENTS.md).
