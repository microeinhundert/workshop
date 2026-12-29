# @microeinhundert/workspace-checks-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md), the project's [`AGENTS.md`](../../AGENTS.md) and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to), read before any change here.

- **The reference** comes from workspace-checks' `packages/workspace-checks/tooling/reference/print-reference.ts` (the command tree with the exit codes of its teardown, the JSON Schema of the configuration, each built-in constructor's options Schema).
- **Names**: `tests/shared/model/docs-names.docs.test.ts` fails when a guide or the package's README names a `workspace-checks` command or flag, a configuration key path or a constructor in an entry's `use` that the code lacks, when a built-in constructor lacks a `###` section on a page of `built-in-checks/` that names each of its options and shows its example, or a row in the table of problems, and when a command that runs or an exit code has no row in the command line guide.
- **Examples run too**: every output a page shows is a file of `examples/`, and `tests/files/examples.*.test.ts` run the built command over a temporary repository and compare. A file of that repository ends in `.txt`, so that no tool here reads one broken on purpose. When the command's output changes, run it and copy what it prints; never write it from memory.
- **The built site**: `built-site.test.ts` and `built-site.findable.test.ts` are workspace-checks' own, beside the shell's suites.
