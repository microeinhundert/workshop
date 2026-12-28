# test-kit: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: the package depends on one workspace alone, `@microeinhundert/effect-kit` (its process runner), and no `config` package may depend on it.
- **`fixtureRepository` and workspaces**: it writes files and does not discover workspaces, because `@microeinhundert/workspaces` would make a dependency cycle.
- **Lint**: the package's `src/` modules count as test code in its lint configuration.
