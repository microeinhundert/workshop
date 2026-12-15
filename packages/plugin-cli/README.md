# @microeinhundert/plugin-cli

Validates and stages ChatGPT plugins, as a command line written with Effect. Private: npm links its `agent-plugin` executable into the workspace, and a plugin workspace runs it from its `lint` script.

## Usage

```sh
npm exec -- agent-plugin validate path/to/plugin
npm exec -- agent-plugin validate --catalog-skill my-skill --catalog-tool my_catalog_tool path/to/plugin
npm exec -- agent-plugin stage path/to/plugin "$RUNNER_TEMP/plugin-stage"
```

## Reference

A plugin is a folder with a portable `plugin.json` (a nonempty `name` and `version`), a `skills/` folder with at least one skill and a connection: an `.app.json` that binds an app to the plugin's name, an `mcp.json` that declares MCP servers, or both. A `.codex-plugin/plugin.json`, the compatibility manifest of older hosts, is optional.

- `agent-plugin validate <plugin>` checks the plugin and prints its name, version and what it connects. It changes no file and calls no service. It requires:
  - every JSON file outside `node_modules` to parse;
  - `plugin.json` to have a nonempty `name` and `version`, and `.codex-plugin/plugin.json`, where there is one, to agree with them;
  - an `.app.json`, where there is one, to bind a nonempty app id to the plugin's name, and an `mcp.json`, where there is one, to declare at least one server under `mcpServers`, each with an `https://` URL; one of the two must be there;
  - every skill folder's `SKILL.md` to declare `name: <folder>` and a description in its front matter, and every local link between a skill's files to reach an existing file and heading.

  `--catalog-skill <skill> --catalog-tool <tool>`, given together, name a skill whose questionnaire comes from a catalog tool: that skill must name the tool and must not restate a numbered stage list.

- `agent-plugin stage <plugin> <out>` copies `plugin.json`, each of `.codex-plugin/plugin.json`, `.app.json` and `mcp.json` the plugin has, and every file below `skills/` to `<out>`, without workspace tooling or file metadata (`._*`, `.DS_Store`, `__MACOSX`), and prints each file it copied. `<out>` must be empty or absent, outside the plugin and not a symbolic link, and no file may be reached through a symbolic link; a failed run removes what it wrote. `stage` does not validate: run `validate` first. A release archives the folder it writes.

`validate` checks the shape of a plugin, not what its skills make ChatGPT do.

## Development

```sh
npm run test --workspace=@microeinhundert/plugin-cli
npm run typecheck --workspace=@microeinhundert/plugin-cli
npm run lint --workspace=@microeinhundert/plugin-cli
```
