# @microeinhundert/studio-plugin-cli

Validates and stages plugin deliverables with Effect. npm links its `studio-plugin` executable into the workspace.

```sh
npm exec -- studio-plugin validate --catalog-skill flux-person-compose-studio projects/studio/apps/plugin
npm exec -- studio-plugin stage projects/studio/apps/plugin "$RUNNER_TEMP/plugin-stage"
```

The skill named by `--catalog-skill` must defer to `compose_stage_catalog` rather than restate its stages. `stage` validates nothing; the release workflow archives the folder it writes.

## Checking what the skill promises

`validate` checks the shape of the plugin, not what its skill makes ChatGPT do. Two checks cover behaviour:

- The snapshot ID table of `projects/studio/apps/plugin/skills/flux-person-compose-studio/references/snapshot-scenes.md` is a test: `projects/studio/packages/image-search/tests/shared/model/snapshot-id.skill.test.ts` decodes every example ID, and every ID the table reads out of a message, under `SnapshotIdSchema`, and every text it names as no ID must fail to decode, so the table and the schema cannot drift.
- A promise about wording (a pasted ID is recognised inside free text) is a manual check, since a model's reading cannot run in CI: put a row for it in the table of messages and readings of the reference (message, then the reading or tool call it must lead to), and after a change to the skill's wording send each row's message to the plugin in ChatGPT and compare. A new case is a new row.
