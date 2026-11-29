# @studio/plugin-cli

Validates and stages plugin deliverables with Effect. npm links its `studio-plugin` executable into the workspace.

```sh
npm exec -- studio-plugin validate --catalog-skill flux-person-compose-studio apps/plugin
npm exec -- studio-plugin stage apps/plugin "$RUNNER_TEMP/plugin-stage"
```

The skill named by `--catalog-skill` must defer to `compose_stage_catalog` rather than restate its stages. `stage` validates nothing; the release workflow archives the folder it writes.
