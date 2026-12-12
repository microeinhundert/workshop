# @microeinhundert/workspace-checks-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell is the shell's README.

## What keeps the docs true to the code

- **The reference is generated**, never committed: `content/docs/reference/` comes from workspace-checks' `tooling/reference/print-reference.ts` (the command tree with the exit codes of its teardown, the JSON Schema of the configuration with each key's `description`, each built-in constructor's options Schema). `npm run build` and `npm run dev` generate it first.
- **Names are checked.** `tests/shared/model/docs-names.docs.test.ts` fails when a guide or the package's README names a `workspace-checks` command or flag, a configuration key path or a constructor in an entry's `use` that the code lacks, when a built-in constructor has no `###` section in the built-in Checks guide, and when a command that runs or an exit code has no row in the command line guide.
- **No internal names.** `tests/files/docs-internal-names.test.ts` and `tests/files/built-site.internal-names.test.ts` fail when a page, example, generated page or the built site names a monorepo package other than `@microeinhundert/workspace-checks`, or a path into one. An example path may start in `packages/`, `apps/` or `projects/` as long as the repository has no workspace there (`packages/ui` is fine, `packages/effect-kit` is a real path and fails).
- **Examples compile and run.** Every `examples/**/*.ts` is covered by the type check (it covers `examples/` too); `examples/extending/todo-free.test.ts` runs the guide's Check over a temporary repository.
- **The built site** is checked by the shell's suites, registered by `tests/files/docs-contribution.test.ts` with this project's expected pages; `built-site.test.ts` and `built-site.findable.test.ts` are workspace-checks' own.

## The information architecture

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written, in the order a newcomer learns) and **API reference** (generated). A guide links to the reference rather than repeating its tables. Hand-written pages name no source path, the examples use neutral names (`@acme/…`), and terms follow the project's [`GLOSSARY.md`](../../GLOSSARY.md).

| Guides section | Page                                   |
| -------------- | -------------------------------------- |
| Introduction   | `index.mdx`                            |
| Get started    | `getting-started.mdx`                  |
| Concepts       | `configuration.mdx`, `baseline.mdx`    |
| Checks         | `built-in-checks.mdx`, `extending.mdx` |
| Run it         | `command-line.mdx`                     |
| More           | `differences.mdx`                      |
