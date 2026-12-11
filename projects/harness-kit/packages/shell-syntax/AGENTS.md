# @microeinhundert/harness-kit-shell-syntax: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md).

- The package is private and bundled into `@microeinhundert/harness-kit`'s published build; its entry, `src/app/shell-syntax.ts`, is the only export and names the public API once. The kit keeps it in a chunk off the hook path (the project's `AGENTS.md`).
- The tests under `tests/features/invocation/model/` name each parser edge case of `projects/harness-kit/docs/reference-harness/inventory/01-core-hooks.md` (`lib.sh`) and `05-ops.md` (`guard-kubectl`) after the case it covers. A property test checks that parsing the command line `CommandLine.join` writes for any words gives the words back.
