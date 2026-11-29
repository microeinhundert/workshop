# @studio/vite-plugins

The Studio's own Vite plugins: CSS module scoping with generated class-name typings, the browser bundle embedded into the Worker as the virtual `studio:assets` module, and the Effect UI DevTools under `vp dev`. The package carries the Turborepo tag `config`.

## Exports

| Export                                 | Module                            | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@studio/vite-plugins/css-modules`     | `src/app/vite/css-modules.ts`     | `STUDIO_CSS`, the one `generateScopedName` (`[local]_[hash:6]`, hashed from the module's root-relative path) every build and test run shares, and `studioCssModules()`, which compiles CSS modules in Vite's module graph and writes a `<name>.module.css.d.ts` typing beside each.                                                                                                                                                                                                                                                 |
| `@studio/vite-plugins/studio-assets`   | `src/app/vite/studio-assets.ts`   | `studioAssets({ entries })`: serves the Worker the virtual `studio:assets` module, an in-memory browser build of the given `document` and `hydrate` entries with one content-hashed stylesheet and the project config's DevTools defines.                                                                                                                                                                                                                                                                                           |
| `@studio/vite-plugins/studio-devtools` | `src/app/vite/studio-devtools.ts` | `studioDevTools({ enabled, port })`: in every run, the defines `import.meta.env.STUDIO_DEVTOOLS` (`'true'` under `vp dev` when enabled, else `'false'`) and `import.meta.env.STUDIO_DEVTOOLS_SERVER` (`DevToolsServer.url({ port })`, port `DevToolsServer.defaultPort` by default); when enabled, the `@effect/ui-devtools` server and its MCP endpoint beside the dev server, failing the dev server when the port is taken and closing with it, without the package plugin's HTML injection, since the Worker renders the pages. |

`src/app/vite/browser-bundle.ts` runs the browser build (`base: './'`, so the chunks a dynamic `import()` preloads resolve against the importing chunk under `/assets/`, `cssCodeSplit: false`, `preserveEntrySignatures: 'exports-only'`, minified ES modules, the project config ignored so the Worker's plugins never apply to browser code); `src/app/vite/bundle-output.ts` selects, hashes and names its output. In `vp dev`, an edit of any module the last bundle was built from, in the project or in a workspace package, reloads `studio:assets`, which recompiles the bundle on its next import; after a failed build, which leaves no module list, an edit of any script or stylesheet does.

The Site registers the plugins in `apps/site/vite.config.ts` and declares the `studio:assets` module in `apps/site/src/app/assets.d.ts`. The UI kit (`packages/ui/`) runs its tests with `STUDIO_CSS`, so its primitives render the class names of the deployed build.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`. Every module is build tooling that Vite runs, so `vite.config.ts` lifts the rules that assume an application runtime for `src/**` (`studio/no-detached-effect-run`, `studio/no-effect-promise`, `studio/no-encoded-failure-cause`). Tests mirror `src/` in `tests/`, which the Site's `tests/tooling/test-layout.test.ts` checks; they build real browser projects in temporary directories, and `tests/app/vite/studio-assets.test.ts` drives a real Vite development server. The package does not use `@studio/test-kit`, since Turborepo's boundaries keep `config` packages from depending on a `library`; its own helpers live in `tests/helpers/`. `npm run test:coverage` fails below 90% of the lines and branches of `src/`. The Site's deployment-artifact suite (`apps/site/tests/app/worker.artifact.test.ts`) tests the plugins through the built Worker as well.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
npm test             # every suite
npm run test:coverage # every suite with coverage, failing below 90% of lines or branches
```
