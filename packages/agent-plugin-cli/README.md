# @microeinhundert/agent-plugin-cli

This package is a command line that validates and stages agent plugins for ChatGPT (and Codex) and for Claude Code. One run can check plugins of both platforms. The package is private.

## Usage

npm links the `agent-plugin` executable into the workspace:

```sh
npx --no-install agent-plugin validate path/to/chatgpt path/to/claude
npx --no-install agent-plugin validate --strict path/to/plugin
npx --no-install agent-plugin validate --target submission --format json path/to/plugin
npx --no-install agent-plugin validate --platform claude path/to/plugin-without-manifest
npx --no-install agent-plugin validate --catalog-skill my-skill --catalog-tool my_catalog_tool path/to/plugin
npx --no-install agent-plugin stage path/to/plugin "$RUNNER_TEMP/plugin-stage"
```

If a workspace ships a plugin for both platforms, keep each plugin in a folder with the name of its platform. Then validate both in the `lint` script:

```json
{
  "scripts": {
    "lint": "agent-plugin validate --strict chatgpt claude"
  }
}
```

## Reference

### Platforms

The command checks each plugin folder by the rules of one platform. `--platform` names that platform. Without the flag, the command finds the platform from the manifest in the folder:

| Platform    | `--platform` | Marker                                       | What it packages                                                                                                   |
| ----------- | ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ChatGPT     | `chatgpt`    | `plugin.json` or `.codex-plugin/plugin.json` | `plugin.json`, `.codex-plugin/`, `.app.json`, `mcp.json`, `.mcp.json`, `assets/` and `skills/`; nothing else ships |
| Claude Code | `claude`     | `.claude-plugin/plugin.json`                 | The whole folder                                                                                                   |

- A folder with no marker fails with `plugin_platform_unknown`.
- A folder with the markers of both platforms fails with `plugin_platform_ambiguous`. Put each plugin in its own folder, or name the platform.
- A Claude Code plugin can have no manifest. Claude Code then uses the name of the folder. Check such a folder with `--platform claude`.

### `agent-plugin validate <plugin>...`

This command checks each plugin folder. For each one it prints the platform, the name, the version and what the plugin offers. It changes no file and calls no service. If a plugin is invalid, the command reports all plugins and then fails.

Each problem is a diagnostic. It has a severity, a stable code, the file in the plugin, and a sentence that says what to change.

- **An error** makes the plugin invalid. For Claude Code, an error means that Claude Code refuses the plugin.
- **A warning** names something that the host ignores or adjusts. Examples are a skill guide that no link reaches, and a hook entry that Claude Code skips at runtime.

The rules for Claude Code follow `claude plugin validate` and the plugin loader. If ChatGPT has its own code for a problem, the diagnostic uses that code.

Options:

- `--platform chatgpt|claude` checks every plugin of the run for that platform.
- `--target package` (the default) checks a plugin that is installed from a local folder. `--target submission` adds the rules of the platform's public directory.
- `--strict` makes a plugin fail on warnings too.
- `--format text` (the default) prints every diagnostic on standard error, as `<severity> <plugin>/<file>: <message> [<code>]`. It prints one summary line for each plugin on standard output, such as `claude plugin weather 1.2.0 is valid (skill forecast; MCP server weather-api)`.
- `--format json` prints one JSON document on standard output:
  - the target, whether `--strict` was given, and whether every plugin passed;
  - for each plugin, its folder, platform, name, version, components (each kind with its names) and diagnostics.
- `--catalog-skill <skill>` and `--catalog-tool <tool>` go together. They name a skill whose questionnaire comes from a catalog tool. That skill must name the tool and must not repeat a numbered list of stages.

The two hosts treat these cases differently:

| Case                                          | ChatGPT  | Claude Code                                         |
| --------------------------------------------- | -------- | --------------------------------------------------- |
| A skill that breaks the conventions of skills | An error | A warning: it loads and gets the name of its folder |
| A symbolic link                               | An error | A warning: Claude Code follows it                   |
| An archive over the limits                    | An error | Not checked                                         |

The command never reads files that no host reads: `node_modules`, `.git`, `.DS_Store`, `__MACOSX` and `._*`.

### `agent-plugin stage <plugin> <out>`

This command copies the files that the platform packages to `<out>` and prints each one. A release archives that folder. Run `validate` first, because `stage` does not validate.

- `<out>` must be empty or absent. It must be outside the plugin and must not be a symbolic link.
- The plugin must contain no symbolic link, also for Claude Code, because a release must not depend on files outside the plugin. `stage` refuses a link before it writes anything.
- `stage` does not copy `node_modules`, `.git` and file metadata (`._*`, `.DS_Store`, `__MACOSX`).
- `--platform` works as in `validate`.
- If a run fails, it removes what it wrote.

## Limits

- The command checks the shape of a plugin. It does not check what a skill makes the host do.
- It checks a plugin, not a marketplace. It does not read a Codex `marketplace.json` or a Claude Code `.claude-plugin/marketplace.json`.
- It cannot check what depends on the upload:
  - the size of a compressed ChatGPT archive;
  - whether a version is higher than the published one;
  - the safety scan and the policy review of Claude Code's directory.
- For a Claude Code submission, it reads `README.md` and `LICENSE` only from the plugin folder. Claude Code's own check also looks in the repository root.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
