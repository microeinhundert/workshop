# release-kit docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, the base path, the shared suites) is the shell's [README](../../../../apps/docs/README.md), and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to) its `AGENTS.md`: read that before you change a page, an example or a generator.

- **The reference**: `content/docs/reference/cli.mdx` comes from release-kit's command tree and `configuration.mdx` from the JSON Schema of its configuration.
- **Names** are checked by `tests/shared/model/docs-names.docs.test.ts`, in the guides and in the package's README, which it reads from the installed package (`tests/helpers/docs-files.ts`), so it must exist.
- **Examples**: every `examples/**/*.ts` is a `release.config.ts` written against `defineConfig`.
- **The guides** go from the introduction to get started, concepts, targets, operate and troubleshooting. They describe only what release-kit does: snapshot lanes (`push` and `pull_request` sources) are named as accepted by the configuration but not released into.
