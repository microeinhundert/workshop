# workspaces: agent instructions

Adds to the root `AGENTS.md`.

- **One place**: the chain "read the root manifest, take its `workspaces`, split the `!` negations, glob `<glob>/package.json`, decode each manifest" is written here and nowhere else. A field a caller needs from a manifest is added to `PackageManifestSchema`, so a manifest is decoded once and never again with a schema of its own.
- **Layering**: the package is tagged `config`, so any workspace can depend on it.
