# @microeinhundert/openai-plugin-cli

Validates and stages OpenAI plugins (for ChatGPT and Codex), as a command line written with Effect. Private: npm links its `openai-plugin` executable into the workspace, and a plugin workspace runs it from its `lint` script.

## Usage

```sh
npm exec -- openai-plugin validate path/to/plugin
npm exec -- openai-plugin validate --strict path/to/plugin path/to/other-plugin
npm exec -- openai-plugin validate --target submission --format json path/to/plugin
npm exec -- openai-plugin validate --catalog-skill my-skill --catalog-tool my_catalog_tool path/to/plugin
npm exec -- openai-plugin stage path/to/plugin "$RUNNER_TEMP/plugin-stage"
```

## Reference

A plugin is a folder with a manifest: the portable `plugin.json`, the Codex manifest `.codex-plugin/plugin.json`, or both. The manifest names the plugin, its skills and how it reaches a service: an app bound in `.app.json`, MCP servers declared in `mcp.json` (or `.mcp.json`), or both.

### `openai-plugin validate <plugin>...`

Checks each plugin folder and prints, for each one, its name, version and what it offers (its skills, apps and MCP servers). It changes no file and calls no service. It fails when any plugin is invalid, after reporting all of them.

Each problem it finds is a diagnostic with a severity, a stable code (ChatGPT's own code where ChatGPT has one, such as `plugin_manifest_missing` or `skill_link_target_missing`), the file it is in and a sentence saying what to change. An error makes the plugin invalid. A warning names something ChatGPT ignores or adjusts, such as a skill guide that no link reaches or a manifest no field declares.

It checks:

- **Manifests**: they parse, follow the supported schema, have a name, a semantic version, a description and an author, use only supported fields, and agree with each other where there are two. Each path a manifest declares stays inside the plugin and points to a file or folder that exists.
- **Interface**: the listing fields have the right type and length: display name, short and long description, developer name, category, capabilities, default prompts, brand colours and the `https` URLs. The logo and composer icon must be real PNG, JPEG, WebP or SVG files of a usable size.
- **Connection**: an `.app.json` binds well-formed app ids without repeating one. Every server in `mcp.json` has a name, a transport, an `https` URL and complete auth settings.
- **Skills**: every skill folder holds a `SKILL.md` with front matter, whose `name` matches the folder, with a description and a body. An `agents/openai.yaml`, where there is one, is well-formed. Every local link between a skill's files reaches an existing file and heading, and every guide is reached by a link.
- **Package**: the folder holds only files and folders, with no symbolic links and no credentials. It stays within ChatGPT's limits on entries, path depth, path names and file size.

Options:

- `--target package` (the default) checks a plugin installed from a local package. `--target submission` adds the rules for a submission to the public directory: a category, the privacy, terms, support and website URLs, a developer name, listing text within the directory's lengths, a logo and a composer icon. It also refuses app settings that the review leaves out.
- `--strict` fails a plugin on warnings as well as errors.
- `--format text` (the default) prints every diagnostic on standard error, as `<severity> <plugin>/<file>: <message> [<code>]`, and one summary line per plugin on standard output. `--format json` prints one JSON document on standard output, with the target, whether `--strict` was given, whether every plugin passed, and each plugin's folder, identity, skills, apps, MCP servers and diagnostics.
- `--catalog-skill <skill> --catalog-tool <tool>`, given together, name a skill whose questionnaire comes from a catalog tool. That skill must name the tool and must not restate a numbered stage list.

It does not check what a skill makes ChatGPT do. It also cannot check two rules of a submission that depend on the upload itself: the size of the compressed archive, and whether the version is higher than the one already published.

### `openai-plugin stage <plugin> <out>`

Copies the parts of the plugin that ChatGPT reads to `<out>`, and prints each file it copied. Those parts are `plugin.json`, `.codex-plugin/`, `.app.json`, `mcp.json`, `.mcp.json`, `assets/` and `skills/`, whichever the plugin has. It leaves out the workspace files beside them (`package.json`, a README, build output), `node_modules` and file metadata (`._*`, `.DS_Store`, `__MACOSX`). `<out>` must be empty or absent, outside the plugin and not a symbolic link. The plugin must hold no symbolic link, which `stage` refuses before writing anything. A failed run removes what it wrote. `stage` does not validate, so run `validate` first. A release archives the folder it writes.

## Development

```sh
npm run test --workspace=@microeinhundert/openai-plugin-cli
npm run typecheck --workspace=@microeinhundert/openai-plugin-cli
npm run lint --workspace=@microeinhundert/openai-plugin-cli
```
