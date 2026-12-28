# release-kit docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, the base path, the shared suites) is the shell's [README](../../../../apps/docs/README.md).

## What keeps the docs true to the code

- **The reference is generated and not committed.** `content/docs/reference/cli.mdx` comes from release-kit's command tree and `configuration.mdx` from the JSON Schema of its configuration, each key's `description` annotation included. `npm run build` and `npm run dev` run the generation first.
- **Names are checked.** `tests/shared/model/docs-names.docs.test.ts` fails when a guide or the package's README names a `release-kit` command, flag or configuration key path the code lacks. The package README is read from the installed package (`tests/helpers/docs-files.ts`), so it must exist.
- **No internal names.** `tests/files/docs-internal-names.test.ts` fails when a page, example or generated page names a monorepo package other than `@microeinhundert/release-kit`, or a path into it; `tests/files/built-site.internal-names.test.ts` does the same for the built site.
- **Examples compile.** Every `examples/**/*.ts` is a `release.config.ts` written against `defineConfig`, covered by the type check.
- **The built site** is checked by the shell's suites. `tests/files/docs-contribution.test.ts` registers the ones that drive no browser; the three that do (axe, phone widths, "Copy Markdown") have a test file each so that CI's shards can spread them. The suites that read `dist/pages` need a current build: `npm test` makes it, a run of one suite with `npx vp test` needs `npm run build` first.

## The guides

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written, in the order a newcomer learns: introduction, get started, concepts, targets, operate, troubleshooting) and **API reference** (generated). A guide links to the reference rather than repeating it.

The pages describe only what release-kit does: snapshot lanes (`push` and `pull_request` sources) are named as accepted by the configuration but not released into. Hand-written pages name no source path, and the examples use neutral names (`widgets`, `@acme/widgets`); terms follow the project's [`GLOSSARY.md`](../../GLOSSARY.md).
