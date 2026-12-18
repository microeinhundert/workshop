# Recast: agent instructions

Recast places a person from one photo into another with FLUX, as a plugin for ChatGPT and for Claude Code on the first-party FLUX MCP server ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the work is

- **The plugins** are in [`apps/plugin/`](apps/plugin/README.md), one folder per platform: `chatgpt/` (`plugin.json` with identity and presentation, `mcp.json` with the FLUX MCP server and its OAuth sign-in) and `claude/` (`.claude-plugin/plugin.json`, `.mcp.json`), each with the `recast` skill in `skills/recast/`. They have no code: what they change is what the host does in a conversation.
- **Two skills, one workflow.** The two copies of the skill say the same thing and differ only where the host does (how a question is asked, how photos arrive, how results are shown, how FLUX is signed in to). A change to the workflow lands in both in the same change.
- **The tools are BFL's.** The skill drives the Studio tools the FLUX MCP server publishes (`studio_runs_create`, `studio_tools_run`, `studio_uploads_start` and the rest), and BFL changes them without notice. Their names, fields and limits come from the server itself: in a signed-in session, the tools' own schemas, `studio_models_list` for the settings of `parameters` and `studio_tools_list` for the try-on (all free to read). Without a signed-in session, read [FLUX MCP server](https://docs.bfl.ai/api_integration/mcp_integration.md). BFL's API pages ([FLUX 3.1 Image](https://docs.bfl.ai/flux_3_1/flux31_image_overview.md), [bounding boxes](https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md)) explain what a setting does, but Studio names fields differently and counts the images from 1 where the API counts from 0. A change that relies on a tool's behaviour cites the schema or page that states it.
- **The workflow lives in the skill.** The two modes, the question order, the prompting rules and the spending rules are in each platform's `skills/recast/SKILL.md` and its references, each reference owning one concern; change the reference that owns a rule rather than restating it elsewhere.

## Checking a change

- `npm run lint --workspace=@microeinhundert/recast-plugin` validates both plugins' shapes with the shared `agent-plugin` command ([`@microeinhundert/agent-plugin-cli`](../../packages/agent-plugin-cli/README.md)), with `--strict`, so a warning fails as well: the manifest and its listing fields, the MCP server and its sign-in, the skill's front matter and every reference link.
- What the skill makes its host do no lint can check. Before changing it, try the changed path in ChatGPT and in Claude Code with two real photos, in both modes, and say in the pull request what was tried and what was seen.

## Domain

- Recast's terms are in [`GLOSSARY.md`](GLOSSARY.md); use them in the skill, issues and pull requests.
