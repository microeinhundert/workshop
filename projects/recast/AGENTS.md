# Recast: agent instructions

Recast places a person from one photo into another with FLUX, as a ChatGPT plugin on the first-party FLUX MCP server ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the work is

- **The plugin** is [`apps/plugin/`](apps/plugin/README.md): `plugin.json` (identity and presentation), `mcp.json` (the FLUX MCP server and its OAuth sign-in) and the `recast` skill in `skills/recast/`. It has no code: what it changes is what ChatGPT does in a conversation.
- **The tools are BFL's.** The skill drives the tools the FLUX MCP server publishes (`generate_image`, `generate_variations`, `get_history`, `get_credits`, `request_upload_url`, `get_skill` and the rest); their names, parameters and limits come from BFL's documentation ([FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md), [FLUX 3.1 Image](https://docs.bfl.ai/flux_3_1/flux31_image_overview.md), [bounding boxes](https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md)). A change that relies on a tool's behaviour cites the page that states it; the server's tool list needs a signed-in account, so read the published documentation rather than guess.
- **The workflow lives in the skill.** The two modes, the question order, the prompting rules and the spending rules are in `skills/recast/SKILL.md` and its references, each reference owning one concern; change the reference that owns a rule rather than restating it elsewhere.

## Checking a change

- `npm run lint --workspace=@microeinhundert/recast-plugin` validates the plugin's shape with the shared `openai-plugin` command ([`@microeinhundert/openai-plugin-cli`](../../packages/openai-plugin-cli/README.md)), with `--strict`, so a warning fails as well: the manifest and its listing fields, the MCP server and its sign-in, the skill's front matter and every reference link.
- What the skill makes ChatGPT do no lint can check. Before changing it, try the changed path in ChatGPT with two real photos, in both modes, and say in the pull request what was tried and what was seen.

## Domain

- Recast's terms are in [`GLOSSARY.md`](GLOSSARY.md); use them in the skill, issues and pull requests.
