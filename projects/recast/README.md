# Recast

Recast places a person from one photo into another: it replaces the scene's main subject with them or adds them to the scene, keeping their identity and the scene's realism. It is a plugin for ChatGPT and for Claude Code, with no server of its own: its skill guides the conversation, and the images are made by the first-party FLUX MCP server of Black Forest Labs (`https://mcp.bfl.ai`), which the user signs in to with their own BFL account and credits.

## Workspaces

- [`apps/plugin/`](apps/plugin/README.md): `@microeinhundert/recast-plugin`, the plugins themselves, one folder per platform (`chatgpt/`, `claude/`), each with its manifest, the connection to the FLUX MCP server and the `recast` skill.

## Usage

1. Add the plugin to ChatGPT or Claude Code from this folder's [`apps/plugin/`](apps/plugin/README.md) (its README says how), then connect FLUX when asked: the sign-in chooses the BFL organization that pays for the images.
2. Give two photos, the scene first and the person second, and ask Recast to put the person into the scene.
3. Pick a mode. **Surprise me** makes every creative choice from the photos and generates one image. **Walk through** asks one question at a time (operation, target or placement, pose, clothing, hair, expression, gaze, accessories, framing) and then generates one image.
4. Ask for changes, a repeat or more variations of a result; your FLUX Studio Library keeps every image.

Recast spends credits only when you ask for an image, and says how many images a request makes before it makes them.

## Development

The plugin's only gate is its lint, which validates both plugins' manifests, MCP connections and skills: `npm run lint --workspace=@microeinhundert/recast-plugin` ([`apps/plugin/README.md`](apps/plugin/README.md)).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for Recast.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
