# harness-kit: agent instructions

harness-kit is the configurable kit of agent-harness guardrails on Effect that answers Claude Code hooks from one TypeScript configuration; it is published from this repository to the npm registry as `@microeinhundert/harness-kit` ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the code is

- The kit is [`projects/harness-kit/packages/harness-kit/`](packages/harness-kit/AGENTS.md) and its shell parser [`projects/harness-kit/packages/shell-syntax/`](packages/shell-syntax/AGENTS.md) (`@microeinhundert/harness-kit-shell-syntax`, bundled into the kit).
- The kit's bundle keeps the shell parser in a chunk off the hook path; importing a parser export on the hook path, or using one across that boundary while a module loads, fails only in the import-graph and packed-package tests. The boundary, its `OFF_CHUNK_EXPORTS` list and what to do are in [`tooling/pack/shell-syntax-chunk.ts`](packages/harness-kit/tooling/pack/shell-syntax-chunk.ts) (`BOUNDARY_ADVICE`).
- Its docs contribution is [`apps/docs/`](apps/docs/), served by the repository's docs shell at `/<base>/harness-kit/`.
- Its own skill, [`harness-kit-effect`](.agents/skills/harness-kit-effect/SKILL.md) (with `.claude/skills` → `.agents/skills`), names where the kit already follows each rule of the repository's `effect` playbook.
- The kit follows the repository's conventions ([`docs/conventions.md`](../../docs/conventions.md)) with the differences the kit's [`AGENTS.md`](packages/harness-kit/AGENTS.md) lists; its design is spec #643.

## Docs move with the public surface

A change to harness-kit's public surface (its commands and flags, configuration keys, built-in Policies and presets, protocol operations or package exports) updates its docs in the same change: the slice's file in `projects/harness-kit/packages/harness-kit/docs/`, for contributors, and the hand-written pages of the docs contribution that cover it (a built-in Policy's area page under `policies/`, the concepts, the guides).

The reference pages are generated from the code at build time, and the contribution's tests fail when a page names a command, flag, key, built-in, preset or operation the code does not have, or a page's code example does not type-check or run.

The repository's `harness.config.ts` reminds the agent at a stop when the public surface changed and `projects/harness-kit/packages/harness-kit/docs/` did not. It reads the surface from the modules themselves: a module of the public surface starts with the line `// @public-surface: <why>`, so a new one gets that line, and nothing else lists it.

## The repository runs on the kit

The repository's own hooks run the kit (`.claude/settings.json`, generated from the root `harness.config.ts`, whose own Policies are the modules of `tooling/harness/`). The deny rules `settings sync` writes into the settings keep an agent from editing the configuration, its modules and the settings: a person changes the configuration, runs `npx harness-kit settings sync` and commits all three, since CI runs the root's `settings:check` task, which runs the kit from its source and needs no build (as `stop:check` does: both set `MICROEINHUNDERT_SOURCE=true`, which the kit's launcher reads). The root `prepare` script builds the kit on every `npm ci`; while its `dist/` is missing, the hooks print a note and do not run, and the permission rules still hold, until `npm ci --prefix <repository root>` reinstalls or `npm run build -w @microeinhundert/harness-kit` rebuilds it. `npx harness-kit` runs the bin from `src/` meanwhile, slower, with a note on standard error.

## Domain

- The kit's terms are in [`GLOSSARY.md`](GLOSSARY.md): a Policy, a Decision, a Formatter, a Linter, a finding shape, a Preset, a Gate, a Touch, a Stack, each in its one sense.
- Its decisions are [`docs/adr/`](docs/adr/) (0008 to 0014, 0016 to 0019, 0028, 0032, 0045 and 0047). The reference harness it is measured against is [`docs/reference-harness/`](docs/reference-harness/), whose every case the kit's coverage matrix maps to a test, a waiver or an open issue (`npm run -s tracker:check --prefix projects/harness-kit/packages/harness-kit`; CI runs the `tracker:check` task).
- Releases are versioned with Changesets and made by release-kit (ADR 0028): a change to what the kit does for its users adds a changeset naming the kit alone (`npx changeset` at the repository root, the bump and a changelog note); a change to its `tests/`, `docs/` or README needs none, and any other change that ships nothing adds an empty one (`npm run changeset:empty` at the repository root). The kit's Project is [`packages/harness-kit/release.config.ts`](packages/harness-kit/release.config.ts), run by [`.github/workflows/harness-kit-release.yml`](../../.github/workflows/harness-kit-release.yml), which versions pending changesets in a release pull request on `changeset-release/harness-kit`, and once it is merged stages the version on npm for a maintainer to approve with two-factor authentication and tags `harness-kit@x.y.z`; the kit's [Releasing](packages/harness-kit/docs/agents/releasing.md) has the details.
