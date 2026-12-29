# @microeinhundert/agent-plugin-cli

Validates and stages agent plugins for ChatGPT (and Codex) and for Claude Code, as a command line written with Effect. One run can check plugins of both platforms: each plugin folder is checked by the rules of the platform it is written for. Private: npm links its `agent-plugin` executable into the workspace, and a plugin workspace runs it from its `lint` script.

## Usage

```sh
npm exec -- agent-plugin validate path/to/chatgpt path/to/claude
npm exec -- agent-plugin validate --strict path/to/plugin
npm exec -- agent-plugin validate --target submission --format json path/to/plugin
npm exec -- agent-plugin validate --platform claude path/to/plugin-without-manifest
npm exec -- agent-plugin validate --catalog-skill my-skill --catalog-tool my_catalog_tool path/to/plugin
npm exec -- agent-plugin stage path/to/plugin "$RUNNER_TEMP/plugin-stage"
```

A workspace that ships a plugin for both platforms keeps each in a folder named after its platform, and validates both in one call:

```json
{
  "scripts": {
    "lint": "agent-plugin validate --strict chatgpt claude"
  }
}
```

## Reference

### Platforms

Each plugin folder is checked for one platform. The platform is the one `--platform` names, or else the one whose manifest the folder holds:

| Platform    | `--platform` | Marker                                       | What it packages                                                                                                   |
| ----------- | ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ChatGPT     | `chatgpt`    | `plugin.json` or `.codex-plugin/plugin.json` | `plugin.json`, `.codex-plugin/`, `.app.json`, `mcp.json`, `.mcp.json`, `assets/` and `skills/`; nothing else ships |
| Claude Code | `claude`     | `.claude-plugin/plugin.json`                 | The whole folder                                                                                                   |

A folder with no marker fails with `plugin_platform_unknown`, and a folder with the markers of both fails with `plugin_platform_ambiguous`: keep each platform's plugin in a folder of its own, or name the platform. A Claude Code plugin may have no manifest at all (Claude Code then names it after its folder); check such a folder with `--platform claude`.

### `agent-plugin validate <plugin>...`

Checks each plugin folder and prints, for each one, its platform, name, version and what it offers. It changes no file and calls no service. It fails when any plugin is invalid, after reporting all of them.

Each problem it finds is a diagnostic with a severity, a stable code, the plugin-relative file it is in and a sentence saying what to change. The codes for ChatGPT are its own where it has one. An error makes the plugin invalid. A warning names something the host ignores or adjusts, such as a skill guide no link reaches or a hook entry Claude Code skips at runtime. The Claude Code rules follow what `claude plugin validate` and the plugin loader do: an error here is a plugin Claude Code refuses, a warning one it loads with something left out.

Options:

- `--platform chatgpt|claude` checks every plugin of the run for that platform instead of detecting it.
- `--target package` (the default) checks a plugin installed from a local folder. `--target submission` adds the rules of the platform's public directory.
- `--strict` fails a plugin on warnings as well as errors.
- `--format text` (the default) prints every diagnostic on standard error, as `<severity> <plugin>/<file>: <message> [<code>]`, and one summary line per plugin on standard output, such as `claude plugin weather 1.2.0 is valid (skill forecast; MCP server weather-api)`. `--format json` prints one JSON document on standard output: the target, whether `--strict` was given, whether every plugin passed, and for each plugin its folder, platform, name, version, components (each kind with its names) and diagnostics.
- `--catalog-skill <skill> --catalog-tool <tool>`, given together, name a skill whose questionnaire comes from a catalog tool. That skill must name the tool and must not restate a numbered stage list.

The rules follow the host. ChatGPT refuses a skill that breaks the conventions of one, a symbolic link and an archive over its limits; Claude Code loads the first, naming the skill after its folder, and follows the second, so for a Claude Code plugin both are warnings. Files that no host reads (`node_modules`, `.git`, `.DS_Store`, `__MACOSX` and `._*`) are never read.

### `agent-plugin stage <plugin> <out>`

Copies the files the platform packages to `<out>` and prints each one. It leaves out `node_modules`, `.git` and file metadata (`._*`, `.DS_Store`, `__MACOSX`). It takes `--platform` as `validate` does. `<out>` must be empty or absent, outside the plugin and not a symbolic link. The plugin must hold no symbolic link, even for Claude Code, since a release must not depend on what lies outside it; `stage` refuses one before writing anything. A failed run removes what it wrote. `stage` does not validate, so run `validate` first. A release archives the folder it writes.

## Limits

- It checks the shape of a plugin, never what a skill makes the host do.
- It checks a plugin, not a marketplace: neither a Codex `marketplace.json` nor a Claude Code `.claude-plugin/marketplace.json` and its entries are read.
- It cannot check what depends on the upload itself: the size of a compressed ChatGPT archive, whether a version is higher than the one already published, or the safety scan and policy review of Claude Code's directory.
- For a Claude Code submission it reads `README.md` and `LICENSE` from the plugin folder only; Claude Code's own check also falls back to the repository root.

## Development

The gates are the workspace's `test`, `test:coverage`, `typecheck` and `lint` scripts. The contributor rules, among them how a rule is matched against the host, are in [`AGENTS.md`](AGENTS.md).
