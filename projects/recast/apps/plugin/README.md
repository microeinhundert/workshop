# Recast plugin

The Recast ChatGPT plugin: [`plugin.json`](plugin.json) (its identity and presentation), [`mcp.json`](mcp.json) (the first-party FLUX MCP server at `https://mcp.bfl.ai` and its OAuth sign-in) and the [`recast`](skills/recast/SKILL.md) skill. It holds no code; `package.json` and `turbo.json` are workspace tooling and are not part of the plugin.

## Usage

Install it in the ChatGPT desktop app from a personal marketplace ([Package your plugin](https://developers.openai.com/plugins/build/plugins#install-a-local-plugin-manually)):

1. Copy the plugin's files into `~/.codex/plugins/recast`, without the workspace tooling:

   ```sh
   npm exec -- openai-plugin stage projects/recast/apps/plugin ~/.codex/plugins/recast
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

3. Restart the ChatGPT desktop app, open the Plugins Directory, choose the personal marketplace and install Recast. ChatGPT asks you to sign in to FLUX: the organization you pick there pays for every image.
4. In a new chat, attach the scene photo and then the person photo and ask Recast to put the person into the scene.

After a change, stage the plugin again into an emptied folder and restart the app.

## Reference

- **The workflow**: the skill's [`SKILL.md`](skills/recast/SKILL.md) routes each request (a new composition, a change, variations, an outfit-only change, the history) and owns the two modes and the spending rules; each file in [`references/`](skills/recast/references/) owns one concern: the [choices](skills/recast/references/questions.md), the [pose](skills/recast/references/pose.md), the [hair fall](skills/recast/references/hair-fall.md), [products](skills/recast/references/products.md), [photos from the web](skills/recast/references/web-search.md), the [caption](skills/recast/references/one-final-frame.md), the [layout](skills/recast/references/box-layout.md), the [FLUX prompting rules](skills/recast/references/flux-prompting-rules.md) and [generating and delivering](skills/recast/references/generate-and-deliver.md).
- **The tools** are the FLUX MCP server's, as BFL documents them: [FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md), [FLUX 3.1 Image](https://docs.bfl.ai/flux_3_1/flux31_image_overview.md) and its [bounding boxes](https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md).
- **Billing**: every image is billed in BFL credits to the organization chosen at the FLUX sign-in; Recast makes none without the user's request and says the count before each call.

## Development

`npm run lint --workspace=@microeinhundert/recast-plugin` validates the plugin with the shared [`openai-plugin`](../../../../packages/openai-plugin-cli/README.md) command, with `--strict`: the manifest and its listing fields, the `https` MCP server and its sign-in, the skill's front matter and every link between the skill's files. What the skill makes ChatGPT do no lint checks: try a changed path in ChatGPT with two real photos, in both modes.
