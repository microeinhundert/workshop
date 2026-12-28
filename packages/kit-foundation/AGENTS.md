# kit-foundation: agent instructions

Adds to the root `AGENTS.md`.

- **Stand-in tool**: the tests describe a tool as `demo-kit` (`tests/helpers/demo-tool.ts`).
- **Modules that import nothing**: `src/app/compile-cache.ts`, `src/app/load-failure.ts`, `src/app/supported-environment.ts` and `src/app/kit-launcher.mjs` follow `PRE_EFFECT_MODULE_RULES` (`vite.config.ts`), since a tool's bin runs them before it loads anything else.
- **The kit launcher** is plain JavaScript, since each kit copies it into its `bin/` and npm runs it before any build; change it here only, then copy it over each kit's `bin/kit-launcher.mjs` (the `kit-launchers` Check of `repository-checks` fails on a copy that differs). Its tests run it as a process (`tests/files/kit-launcher.test.ts`).
