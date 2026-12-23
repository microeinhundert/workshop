# kit-foundation: agent instructions

Adds to the root `AGENTS.md`.

- **Stand-in tool**: the tests describe a tool as `demo-kit` (`tests/helpers/demo-tool.ts`); no real tool is named in the sources.
- **Bundled, never installed**: a tool lists the package as a devDependency, which `vp pack` bundles, code and declarations, with no option of its own (`deps.alwaysBundle` changes nothing for a devDependency; `deps.onlyImport` fails a build that would import it). The declaration emit leaves out a file it resolves through `node_modules`, so a tool's `tsconfig.declarations.json` reaches the sources through `paths`.
- **Modules that import nothing**: `src/app/compile-cache.ts`, `src/app/load-failure.ts`, `src/app/supported-environment.ts` and `src/app/kit-launcher.mjs` follow `PRE_EFFECT_MODULE_RULES` (`vite.config.ts`), since a tool's bin runs them before it loads anything else.
- **The kit launcher** is plain JavaScript, since each kit copies it into its `bin/` and npm runs it before any build; change it here only, then copy it over each kit's `bin/kit-launcher.mjs` (the `kit-launchers` Check of `repository-checks` fails on a copy that differs). Its tests run it as a process (`tests/files/kit-launcher.test.ts`).
- **Provide order**: `effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so `withFailureReport` sits inside it and never sees the layer's build; `withLayerFailureReport` reports that. `runMain` gets `disableErrorReporting: true` because its own report would go to standard output.
- **Coverage** must stay at 90 %.
