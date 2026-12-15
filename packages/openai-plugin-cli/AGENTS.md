# openai-plugin-cli: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: the package is tagged `tooling` in Turborepo's boundaries: a plugin workspace (tagged `artifact`) takes it as a devDependency, and it names no project.
- **What it checks**: the shape of a plugin, never what a skill makes ChatGPT do. A project that wants a skill's wording checked keeps that check in its own folder, as a test of its own or a manual check its `AGENTS.md` describes.
- **No project's names**: a rule that only one plugin needs takes its names from a flag (as `--catalog-skill` and `--catalog-tool` do), never from the code.
