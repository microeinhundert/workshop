# Third-party agent resources

## Skills

Third-party skills are installed from [skills.sh](https://skills.sh) with the skills CLI, never copied in by hand. `skills-lock.json` (in the repository root, next to `package.json`) records each skill's source, path, content hash and, where pinned, its ref. Do not edit an installed skill; change what the lock file pins instead.

- Add a skill: `npx skills add <owner/repo> --skill <name> --agent claude-code -y`, run from the repository root. The skill lands in `.agents/skills/<name>/`, which Claude Code reads through the symlink `.claude/skills`. Add its row below; the format check skips it already, since the root `vite.config.ts` reads the installed skills from `skills-lock.json`.
- Pin a skill to a release: pass the tree URL of the tag, e.g. `npx skills add https://github.com/<owner>/<repo>/tree/<tag>/<path-to-skill> --agent claude-code -y`.
- Restore all skills from the lock file: `npx skills experimental_install`. Refresh unpinned skills: `npx skills update -p -y`.
- Remove a skill: `npx skills remove <name> -y`, which also drops it from `skills-lock.json`, then drop its row below.

| Skill                           | Source                                                                                                           | Pinned to | License    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------- | ---------- |
| `effect-ts`                     | [Effect-TS/skills](https://github.com/Effect-TS/skills) `skills/effect-ts`                                       | latest    | MIT        |
| `cloudflare`                    | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/cloudflare`                                    | latest    | Apache-2.0 |
| `workers-best-practices`        | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/workers-best-practices`                        | latest    | Apache-2.0 |
| `workers-development`           | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/workers-development`                           | latest    | Apache-2.0 |
| `wrangler`                      | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/wrangler`                                      | latest    | Apache-2.0 |
| `ask-matt`                      | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/ask-matt`                          | latest    | MIT        |
| `codebase-design`               | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/codebase-design`                   | latest    | MIT        |
| `diagnosing-bugs`               | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/diagnosing-bugs`                   | latest    | MIT        |
| `domain-modeling`               | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/domain-modeling`                   | latest    | MIT        |
| `grill-me`                      | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/grill-me`                         | latest    | MIT        |
| `grill-with-docs`               | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/grill-with-docs`                   | latest    | MIT        |
| `grilling`                      | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/grilling`                         | latest    | MIT        |
| `handoff`                       | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/handoff`                          | latest    | MIT        |
| `impeccable`                    | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) `.agents/skills/impeccable`                          | latest    | Apache-2.0 |
| `implement`                     | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/implement`                         | latest    | MIT        |
| `implement-spec`                | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/implement-spec`                    | latest    | MIT        |
| `improve-codebase-architecture` | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/improve-codebase-architecture`     | latest    | MIT        |
| `pr`                            | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/pr`                                | latest    | MIT        |
| `prototype`                     | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/prototype`                         | latest    | MIT        |
| `research`                      | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/research`                          | latest    | MIT        |
| `retro`                         | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/retro`                             | latest    | MIT        |
| `setup-matt-pocock-skills`      | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/setup-matt-pocock-skills`          | latest    | MIT        |
| `tdd`                           | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/tdd`                               | latest    | MIT        |
| `teach`                         | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/teach`                            | latest    | MIT        |
| `to-questionnaire`              | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/to-questionnaire`                 | latest    | MIT        |
| `to-spec`                       | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/to-spec`                           | latest    | MIT        |
| `to-tickets`                    | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/to-tickets`                        | latest    | MIT        |
| `triage`                        | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/triage`                            | latest    | MIT        |
| `wait-what`                     | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/wait-what`                        | latest    | MIT        |
| `wayfinder`                     | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/wayfinder`                         | latest    | MIT        |
| `wizard`                        | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/wizard`                            | latest    | MIT        |
| `writing-for-agents`            | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/productivity/writing-for-agents`               | latest    | MIT        |
| `dont-repeat-yourself`          | [marekkirejczyk/skills](https://github.com/marekkirejczyk/skills) `skills/dont-repeat-yourself`                  | latest    | MIT        |
| `refactor-tests`                | [marekkirejczyk/skills](https://github.com/marekkirejczyk/skills) `skills/refactor-tests`                        | latest    | MIT        |
| `formal-verification`           | [mattzcarey/everystate](https://github.com/mattzcarey/everystate) `skills/formal-verification`                   | `v0.4.2`  | MIT        |
| `writing-user-docs`             | [callstackincubator/agent-skills](https://github.com/callstackincubator/agent-skills) `skills/writing-user-docs` | latest    | MIT        |
| `component-docs`                | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/component-docs`                              | `v11.1.0` | MIT        |
| `storybook-setup`               | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/storybook-setup`                             | `v11.1.0` | MIT        |
| `storybook-upgrade`             | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/storybook-upgrade`                           | `v11.1.0` | MIT        |
| `test-stories`                  | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/test-stories`                                | `v11.1.0` | MIT        |
| `ui-review`                     | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/ui-review`                                   | `v11.1.0` | MIT        |
| `write-stories`                 | [storybookjs/skills](https://github.com/storybookjs/skills) `skills/write-stories`                               | `v11.1.0` | MIT        |

The license of each skill is its source repository's license, linked above. `effect` and `effect-ui` are the repository's own playbooks, not third-party skills. `formal-verification` is pinned to the tag of the `everystate` version in the root `package.json`; bump both together. The skills of `storybookjs/skills` are pinned to the tag of the Storybook version in `apps/storybook/package.json`, and are raised together with every `storybook` and `@storybook/*` package; that repository has no license file, and its plugin manifest at the tag says MIT.

## Rules

A rule is not a skill, so the skills CLI cannot install it; it is copied verbatim and pinned here. Do not edit it; refresh it from the source at a newer commit instead.

| Path                          | Source                                                                        | Revision                                   | License    |
| ----------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------ | ---------- |
| `rules/cloudflare-workers.md` | [cloudflare/skills](https://github.com/cloudflare/skills) `rules/workers.mdc` | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |

Rules that ship inside installed packages are read in place in the repository root's `node_modules/`, not copied: `node_modules/effect/AGENTS.md` and `ai-docs/`, `node_modules/@effect/vitest/AGENTS.md`, `node_modules/@effect/platform-node/AGENTS.md`, `node_modules/@effect/ui/AGENTS.md` and `ai-docs/`, `node_modules/@effect/ui-kit/AGENTS.md` and `ai-docs/`, and `node_modules/vite-plus/docs/` (whose agent section in `AGENTS.md` is maintained by `vp config --agent`).
