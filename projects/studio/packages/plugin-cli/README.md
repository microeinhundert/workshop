# @microeinhundert/studio-plugin-cli

Validates and stages plugin deliverables, as a command line written with Effect. Private: npm links its `studio-plugin` executable into the workspace.

## Usage

```sh
npm exec -- studio-plugin validate --catalog-skill flux-person-compose-studio projects/studio/apps/plugin
npm exec -- studio-plugin stage projects/studio/apps/plugin "$RUNNER_TEMP/plugin-stage"
```

## Reference

- `studio-plugin validate <plugin>` checks the plugin's manifests (valid JSON, and `plugin.json` and `.codex-plugin/plugin.json` agreeing on the name, version, description, author and interface they both state, the interface read below `extensions["com.openai"]` of `plugin.json` and at the top of the Codex manifest), its app binding, its skills and the local links between a skill's references, and prints the plugin's name, version and app. It changes no file and calls no service. `--catalog-skill <skill>` names a skill that must defer to `compose_stage_catalog` rather than restate its stages.
- `studio-plugin stage <plugin> <out>` copies the plugin's manifests and skills to `<out>`, without workspace tooling or file metadata, and prints each file it copied. `<out>` must be empty or absent and not a symbolic link; a failed run removes what it wrote. `stage` does not validate: run `validate` first. A release archives the folder it writes.

`validate` checks the shape of the plugin, not what its skill makes ChatGPT do.

## Development

How the skill's promises are checked is in [`AGENTS.md`](AGENTS.md).
