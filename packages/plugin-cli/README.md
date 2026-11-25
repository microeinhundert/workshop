# @studio/plugin-cli

Validates plugin deliverables and standalone skills with Effect. Node.js 26 runs the TypeScript entrypoint directly; npm links its `studio-plugin` executable into the workspace.

```sh
npm exec -- studio-plugin validate apps/plugin
npm exec -- studio-plugin validate-skill apps/plugin/skills/flux-person-compose-studio
```

`validate` checks every JSON file outside `node_modules`, matching root/compatibility manifest names and versions, a nonempty App binding for that name, and every immediate skill directory. Each skill needs folder-matching frontmatter and a description. The Studio skill also delegates to `compose_stage_catalog` rather than restating its stages.

Both commands validate inline Markdown file/section links, numbered ATX heading anchors and reachability from SKILL.md. Fenced examples and external URLs are excluded. Directory traversal reports unreadable files/directories, excludes installed dependencies and does not follow directory symlinks. Validation only reads files; diagnostics use tagged failures rendered by Effect's CLI.

The package follows `apps/site/CONVENTIONS.md`: `src/cli.ts` owns the runtime, commands live in `src/commands/`, and Effect/Vitest tests mirror source paths. It carries the Turborepo `tooling` tag. The static plugin deliverable carries `artifact`, which permits its development dependency on this CLI. Plugin lint includes Markdown inputs and depends on the CLI through the task graph, so guide edits and validator edits invalidate validation's cache.

```sh
npm run fmt --workspace=@studio/plugin-cli
npm run lint --workspace=@studio/plugin-cli
npm test --workspace=@studio/plugin-cli
```

CLI source, dependencies and tests are development tooling; the released plugin keeps its existing manifests, App binding and skills.
