# @studio/plugin-cli

Validates and stages plugin deliverables with Effect. Node.js 26 runs the TypeScript entrypoint directly; npm links its `studio-plugin` executable into the workspace.

```sh
npm exec -- studio-plugin validate --catalog-skill flux-person-compose-studio apps/plugin
npm exec -- studio-plugin stage apps/plugin "$RUNNER_TEMP/plugin-stage"
```

`validate` checks every JSON file outside `node_modules`, matching root/compatibility manifest names and versions, a nonempty App binding for that name, and every immediate skill directory. Each skill needs folder-matching frontmatter and a description. The skill named by `--catalog-skill` must defer to `compose_stage_catalog` rather than restate its stages; the plugin's `lint` script names `flux-person-compose-studio`.

`stage` copies the plugin deliverables (`plugin.json`, `.codex-plugin/plugin.json`, `.app.json` and every file below `skills/`) into a target folder that is empty or missing and outside the plugin, and validates nothing; the release workflow archives that folder. It leaves out workspace tooling and file metadata (`._*`, `.DS_Store`, `__MACOSX`), refuses a symbolic link, and removes the target again when it fails after copying has started.

`validate` also checks inline Markdown file/section links, numbered ATX heading anchors and reachability from SKILL.md. Fenced code blocks, inline code spans and external URLs are excluded. Directory traversal reports unreadable files/directories, excludes installed dependencies and does not follow directory symlinks. Validation only reads files; diagnostics use tagged failures rendered by Effect's CLI.

The package follows `apps/site/CONVENTIONS.md`: `src/app/cli.ts` owns the runtime, commands live in `src/app/cli/`, and Effect/Vitest tests mirror source paths. It carries the Turborepo `tooling` tag. The static plugin deliverable carries `artifact`, which permits its development dependency on this CLI. Plugin lint includes Markdown inputs and depends on the CLI through the task graph, so guide edits and validator edits invalidate validation's cache.

```sh
npm run fmt --workspace=@studio/plugin-cli
npm run lint --workspace=@studio/plugin-cli
npm test --workspace=@studio/plugin-cli
```

CLI source, dependencies and tests are development tooling; the released plugin keeps its existing manifests, App binding and skills.
