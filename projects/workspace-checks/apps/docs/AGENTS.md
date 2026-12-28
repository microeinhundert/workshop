# @microeinhundert/workspace-checks-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell is the shell's [README](../../../../apps/docs/README.md), and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to) its `AGENTS.md`: read that before you change a page, an example or a generator.

- **The reference** comes from workspace-checks' `tooling/reference/print-reference.ts` (the command tree with the exit codes of its teardown, the JSON Schema of the configuration, each built-in constructor's options Schema).
- **Names**: `tests/shared/model/docs-names.docs.test.ts` fails when a guide or the package's README names a `workspace-checks` command or flag, a configuration key path or a constructor in an entry's `use` that the code lacks, when a built-in constructor has no `###` section in the built-in Checks guide, and when a command that runs or an exit code has no row in the command line guide.
- **Examples run too**: `examples/extending/todo-free.test.ts` runs the guide's Check over a temporary repository.
- **The built site**: `built-site.test.ts` and `built-site.findable.test.ts` are workspace-checks' own, beside the shell's suites.

## The guides

| Guides section | Page                                   |
| -------------- | -------------------------------------- |
| Introduction   | `index.mdx`                            |
| Get started    | `getting-started.mdx`                  |
| Concepts       | `configuration.mdx`, `baseline.mdx`    |
| Checks         | `built-in-checks.mdx`, `extending.mdx` |
| Run it         | `command-line.mdx`                     |
| More           | `differences.mdx`                      |
