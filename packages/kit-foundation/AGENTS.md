# kit-foundation: agent instructions

Adds to the root `AGENTS.md`.

- **Stand-in tool**: the tests describe a tool as `demo-kit` (`tests/helpers/demo-tool.ts`); no real tool is named in the sources.
- **Bundled, never installed**: a tool lists the package as a devDependency, which `vp pack` bundles, code and declarations, with no option of its own (`deps.alwaysBundle` changes nothing for a devDependency; `deps.onlyImport` fails a build that would import it). The declaration emit leaves out a file it resolves through `node_modules`, so a tool's `tsconfig.declarations.json` reaches the sources through `paths`.
- **Modules that import nothing**: `src/app/compile-cache.ts` and `src/app/supported-environment.ts` follow `PRE_EFFECT_MODULE_RULES` (`vite.config.ts`), since a tool's bin runs them before it loads anything else.
- **Provide order**: `effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so `withFailureReport` sits inside it and never sees the layer's build; `withLayerFailureReport` reports that. `runMain` gets `disableErrorReporting: true` because its own report would go to standard output.
- **Coverage** must stay at 90 %.
