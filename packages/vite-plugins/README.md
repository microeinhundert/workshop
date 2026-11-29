# @studio/vite-plugins

The Studio's own Vite plugins: CSS module scoping with generated class-name typings, the browser bundle embedded into the Worker as the virtual `studio:assets` module, and the Effect UI DevTools under `vp dev`.

The browser build uses `base: './'`, so the chunks a dynamic `import()` preloads resolve against the importing chunk under `/assets/`, and ignores the project config, so the Worker's plugins never apply to browser code. The UI kit (`packages/ui/`) runs its tests with `STUDIO_CSS`, so its primitives render the class names of the deployed build.

The package does not use `@studio/test-kit`, since Turborepo's boundaries keep `config` packages from depending on a `library`; its own helpers live in `tests/helpers/`.
