# release-kit docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md), the project's [`AGENTS.md`](../../AGENTS.md) and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to), read before any change here.

- **The reference**: `content/docs/reference/cli.mdx` comes from release-kit's command tree and `configuration.mdx` from the JSON Schema of its configuration.
- **Names** are checked by `tests/shared/model/docs-names.docs.test.ts`, in the guides and in the package's README, which it reads from the installed package (`tests/helpers/docs-files.ts`), so it must exist.
- **Examples run**: every output a page shows is a file of `examples/`, and `tests/files/examples.*.test.ts` compare it with what the built command prints in a temporary repository, beside stand-ins for GitHub, the npm registry and `npm`. When the output changes, copy what the failing test shows; never write it from memory. A message no example can bring about stands in the page itself, and its fixed words are listed in `UNREACHABLE` of `examples.troubleshooting.test.ts`.
- **The guides** let a newcomer reach a passing check before anything needs an account, and meet lanes, trains and follow-on releases only under "Go further". They describe only what release-kit does: snapshot lanes (`push` and `pull_request` sources) are named as accepted by the configuration but not released into.
