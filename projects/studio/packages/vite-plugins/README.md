# @microeinhundert/studio-vite-plugins

The Studio's own Vite plugins: CSS module scoping with generated class-name typings, the browser bundle embedded into the Worker as the virtual `studio:assets` module, and the Effect UI DevTools under `vp dev`.

The `studio:assets` module also exports `widgetScript` and `widgetStylesheet`, the text of a second browser build of the `widget` entry the plugin is given. That build is one script with its dynamic imports inlined and a stylesheet of its own, apart from the pages' files and their version, since the Worker inlines both into the HTML of its MCP Apps resource instead of serving them. The plugin is also given the widget's budget (`widgetBudget`: raw and gzipped bytes of the script): each compile logs `widget_script_size` with the script's sizes and the budget, and fails with `WidgetBudgetError` when the script is larger than either (`widget-budget.ts`).

The browser build uses `base: './'`, so the chunks a dynamic `import()` preloads resolve against the importing chunk under `/assets/`, and ignores the project config, so the Worker's plugins never apply to browser code. The UI kit (`projects/studio/packages/ui/`) runs its tests with `STUDIO_CSS`, so its primitives render the class names of the deployed build.

`bundleUnminifiedEntries` (`./browser-bundle`) builds the page entries with the same config, tree-shaking and pure constructors, but unminified, for tooling that reads what the bundle keeps rather than serves it; `lineModules` (`./bundle-modules`) names the module each line of such a chunk starts in, by its source map. The browser tests' `bundle-leftovers` command reads the Site's bundle with both.

The package does not use `@microeinhundert/test-kit`, since Turborepo's boundaries keep `config` packages from depending on a `library`; its own helpers live in `tests/helpers/`.
