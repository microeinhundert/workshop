# test-kit: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: the package depends on one `@microeinhundert/*` package, the `config` package `@microeinhundert/effect-kit` (its process runner); Turborepo's boundaries keep `config` packages from depending on test-kit.
- **No project knowledge**: a helper that knows one project stays in that project's `tests/helpers/`.
- **`fixtureRepository` and workspaces**: it writes files and does not discover workspaces, because `@microeinhundert/workspaces` would make a dependency cycle.
- **Lint**: the package's `src/` modules count as test code in its lint configuration.
