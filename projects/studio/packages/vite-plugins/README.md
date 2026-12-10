# @microeinhundert/studio-vite-plugins

The Studio's own Vite plugins: CSS module scoping with generated class-name typings, the browser bundle embedded into the Worker as the virtual `studio:assets` module, the start of the Worker's clock and the Effect UI DevTools under `vp dev`.

`studioBuildPreset` (`./studio-build-preset`) is what a Studio build lists instead of those pieces: the `css` options (class names scoped as `[local]_[hash:6]`) and the `plugins` every build shares (CSS modules with their typings), plus the clock and the DevTools plugins when it is given their options. The Site's `vite.config.ts`, the UI kit's and the browser build (`browser-bundle`) take it; only the Site gives it options. `studioAssetsPlugin` stays its own export, since it builds with the preset. The plugins that set defines share `configDefines`, which encodes them as JSON literals.

The `studio:assets` module also exports `widgetScript` and `widgetStylesheet`, the text of a second browser build of the `widget` entry the plugin is given. That build is one script with its dynamic imports inlined and a stylesheet of its own, apart from the pages' files and their version, since the Worker inlines both into the HTML of its MCP Apps resource instead of serving them.

The browser build uses `base: './'`, so the chunks a dynamic `import()` preloads resolve against the importing chunk under `/assets/`, and ignores the project config, so the Worker's plugins never apply to browser code. The UI kit (`projects/studio/packages/ui/`) runs its tests with the preset's `css`, so its primitives render the class names of the deployed build.

`bundleUnminifiedEntries` (`./browser-bundle`) builds the page entries with the same config, tree-shaking and pure constructors, but unminified, for tooling that reads what the bundle keeps rather than serves it; `lineModules` (`./bundle-modules`) names the module each line of such a chunk starts in, by its source map. The browser tests' `bundle-leftovers` command reads the Site's bundle with both.

The package does not use `@microeinhundert/test-kit`, since Turborepo's boundaries keep `config` packages from depending on a `library`; its own helpers live in `tests/helpers/`.
