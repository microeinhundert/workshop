# Recast plugin

The Recast plugins, one folder per platform. Each holds no code, only a manifest, the connection to the first-party FLUX MCP server at `https://mcp.bfl.ai`, and the `recast` skill. `package.json`, `turbo.json` and this README are workspace tooling and are not part of either plugin.

| Folder                 | Platform            | Manifest                                                          | MCP server                                                | Skill                                              |
| ---------------------- | ------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------- |
| [`chatgpt/`](chatgpt/) | ChatGPT (and Codex) | [`plugin.json`](chatgpt/plugin.json), with the listing fields     | [`mcp.json`](chatgpt/mcp.json), with its OAuth sign-in    | [`skills/recast/`](chatgpt/skills/recast/SKILL.md) |
| [`claude/`](claude/)   | Claude Code         | [`.claude-plugin/plugin.json`](claude/.claude-plugin/plugin.json) | [`.mcp.json`](claude/.mcp.json), signed in to with `/mcp` | [`skills/recast/`](claude/skills/recast/SKILL.md)  |

## Usage

### ChatGPT

Install it in the ChatGPT desktop app from a personal marketplace ([Package your plugin](https://developers.openai.com/plugins/build/plugins#install-a-local-plugin-manually)):

1. Copy the plugin's files into `~/.codex/plugins/recast`:

   ```sh
   npm exec -- agent-plugin stage projects/recast/apps/plugin/chatgpt ~/.codex/plugins/recast
   ```

2. Add an entry for it to `~/.agents/plugins/marketplace.json`:

   ```json
   {
     "name": "personal",
     "plugins": [
       {
         "name": "recast",
         "source": { "source": "local", "path": "./.codex/plugins/recast" },
         "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
         "category": "Design"
       }
     ]
   }
   ```

3. Restart the ChatGPT desktop app, open the Plugins Directory, choose the personal marketplace and install Recast. ChatGPT asks you to sign in to FLUX: the organization you pick there pays for every image, and Studio is the only access Recast needs.
4. In a new chat, attach the scene photo and then the person photo and ask Recast to put the person into the scene.

After a change, stage the plugin again into an emptied folder and restart the app.

### Claude Code

1. Start Claude Code with the plugin loaded from this folder:

   ```sh
   claude --plugin-dir projects/recast/apps/plugin/claude
   ```

2. Run `/mcp`, choose `plugin:recast:flux` and sign in to FLUX: the organization you pick there pays for every image, and Studio is the only access Recast needs.
3. Give the paths of the scene photo and then the person photo, and ask Recast to put the person into the scene.

Claude Code reads the folder on every start, so a change needs only a restart.

## Reference

- **The workflow**: each platform's `SKILL.md` routes each request (a new composition, a change, variations, an outfit-only change, the history) and owns the two modes and the spending rules; each file in its `references/` owns one concern: the [choices](chatgpt/skills/recast/references/questions.md), the [pose](chatgpt/skills/recast/references/pose.md), the [hair fall](chatgpt/skills/recast/references/hair-fall.md), [products](chatgpt/skills/recast/references/products.md), [photos from the web](chatgpt/skills/recast/references/web-search.md), the [caption](chatgpt/skills/recast/references/one-final-frame.md), the [layout](chatgpt/skills/recast/references/box-layout.md), the [FLUX prompting rules](chatgpt/skills/recast/references/flux-prompting-rules.md) and [generating and delivering](chatgpt/skills/recast/references/generate-and-deliver.md).
- **The two skills** say the same thing and differ only where the host does: ChatGPT's questionnaire tool, web search, image viewer and plugin sign-in in `chatgpt/`; `AskUserQuestion`, `WebSearch`, photos by file path, result links and `/mcp` in `claude/`.
- **The tools** are the FLUX MCP server's, as BFL documents them: [FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md), [FLUX 3.1 Image](https://docs.bfl.ai/flux_3_1/flux31_image_overview.md) and its [bounding boxes](https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md).
- **Billing**: every image is billed in FLUX Studio credits to the organization chosen at the FLUX sign-in; Recast makes none without the user's request and says the count before each call.

## Development

`npm run lint --workspace=@microeinhundert/recast-plugin` validates both plugins with the shared [`agent-plugin`](../../../../packages/agent-plugin-cli/README.md) command, with `--strict`: each manifest, the `https` MCP server and its sign-in, the skill's front matter and every link between the skill's files. What a skill makes its host do no lint checks: try a changed path with two real photos, in both modes, on each platform the change touches.
