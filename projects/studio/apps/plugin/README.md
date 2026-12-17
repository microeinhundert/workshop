# @microeinhundert/studio-plugin

The ChatGPT plugin of the Studio: the app-backed plugin that ChatGPT uses in a conversation, with its manifests, the binding to the Site's app and the `flux-person-compose-studio` skill that guides a composition. Its tools, app identity and connection come from the Site; what it adds is the conversational guidance of its skill. Private: it is not published to npm, and `package.json` and `turbo.json` are workspace tooling that no release of the plugin carries.

## Usage

Update the plugin in ChatGPT through Plugin Creator with the skills in its [`chatgpt/`](chatgpt/) folder, as the project's [README](../../README.md) lays out under "Install the plugin"; then write the version Plugin Creator reports into `chatgpt/plugin.json` and `chatgpt/.codex-plugin/plugin.json` and commit both. Behavior changes to tools, pages or storage belong in the Site; changes to the conversational guidance belong in the skill.

## Reference

- `chatgpt/plugin.json` and `chatgpt/.codex-plugin/plugin.json`: the plugin's manifests, with its name, version and presentation.
- `chatgpt/.app.json`: the binding to the app ChatGPT Sites creates for the Site.
- `chatgpt/skills/flux-person-compose-studio/`: the skill, its `SKILL.md` and the references it loads.

## Development

`npm run lint --workspace=@microeinhundert/studio-plugin` validates the plugin in `chatgpt/` with the `agent-plugin` command of the shared [`@microeinhundert/agent-plugin-cli`](../../../../packages/agent-plugin-cli/README.md), with `--strict` and holding the skill to `compose_stage_catalog`. The release workflow stages `chatgpt/` with the same command, which copies only the manifests, `assets/` and `skills/`.
