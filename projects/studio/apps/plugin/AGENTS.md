# studio-plugin: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

## Checking what the skill promises

`agent-plugin validate` ([`@microeinhundert/agent-plugin-cli`](../../../../packages/agent-plugin-cli/README.md)) checks the shape of the plugin, not what its skill makes ChatGPT do. Two checks cover behaviour:

- **The snapshot ID table is a test.** The `## Snapshot IDs` section of [`chatgpt/skills/flux-person-compose-studio/references/snapshot-scenes.md`](chatgpt/skills/flux-person-compose-studio/references/snapshot-scenes.md) is read by `projects/studio/packages/image-search/tests/shared/model/snapshot-id.skill.test.ts`. It reads three kinds of table row: a provider row (`Commons`, `Flickr`, `Openverse`) gives an example ID, a row of the messages table whose reading starts `Scene` reads an ID out of a message, and a row whose reading starts `No snapshot ID` names texts that are no ID. Every example and every ID read must decode under `SnapshotIdSchema`, and every named non-ID must fail to decode, so the table and the schema cannot drift. The test expects exactly three examples, one per provider, and fails when the section loses its rows of either other kind.
- **A promise about wording is a manual check.** A model's reading cannot run in CI. For a promise such as "a pasted ID is recognised inside free text", put a row in the table of messages and readings (message, then the reading or tool call it must lead to). After a change to the skill's wording, send each row's message to the plugin in ChatGPT and compare. A new case is a new row.
