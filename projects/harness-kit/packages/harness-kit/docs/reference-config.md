# Reference configuration

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the reference configuration rebuilds the old reference harness from the kit's own Policies, with stand-in names. It proves the kit covers what the harness did.

## A reference configuration reproduces the reference harness

`tooling/reference-config/` is a configuration that rebuilds the reference harness of `projects/harness-kit/docs/reference-harness/` from the kit's own constructors, every primitive in v1 scope (`spec.md` §3: P1, P2, P4–P16, P18 and P20), with stand-in names only (the shared branches `main`, `next` and `preview`, the deploy branches `preview/*`, the tracker project `PROJ`, the second cluster CLI `opsctl`).

Its entry is `reference-harness.ts`, which spreads the entries of `session-policies.ts` (P1, P2, P10, P20), `guard-policies.ts` (P9) and `hand-off-policies.ts` (P11–P16), takes the native permission rules of `permission-rules.ts` (P4, P5 and P7, which Claude Code enforces once `settings sync` writes them) and its project catalog from `projects.ts` (P18's gates come from the catalog's kind and the configuration's `gates.derived`).

A Bash rule matches a command's text only, so the reference's context-aware cases (a production context, a branch's name, a push past a pull request's head) are left to auto mode's classifier, the forge's branch protection and CI, and the coverage matrix waives them with ADR 0032.

The folder is kept whole, as a plugin's is: every relative path in it is relative to the folder, so a team copies it, puts its rules below `rules/always/`, `rules/stacks/<stack>/` and `rules/groups/<group>/` and its forge and tracker below `adapters/forge` and `adapters/tracker` (executables of the protocol of [External Policies and adapters](protocol.md); `{ use: 'github', options }` or `{ use: 'jira', options }` puts the kit's own in their place), and runs it with `--config <folder>/reference-harness.ts`. The kit's own protection rules, which `settings sync` writes beside the folder's, cover the settings write of the reference, and `GIT_SAFETY` its hook bypass.

`tests/tooling/reference-config/` proves it through the kit's own seams: `loadConfig` loads and validates the folder, copied beside stand-in adapters (a shell script that answers each operation from a JSON file), and finds a Policy of every constructor that reproduces a reference primitive; `runHook` of `@microeinhundert/harness-kit/testing` answers a representative call per primitive in a clone named `web-app` with the decision the inventory describes (`reference-harness.screening.test.ts` P9, `reference-harness.test.ts` the deny rules `settings sync` writes for P4, P5 and P7, `reference-harness.session.test.ts` P1, P2, P10, `reference-harness.hand-off.test.ts` P11–P16), and `resolveGates` resolves the gates (P18). The coverage matrix names these tests beside each entry they reproduce.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                        | Where                             |
| --------------------------- | --------------------------------- |
| The reference configuration | `tooling/reference-config/`       |
| Its tests                   | `tests/tooling/reference-config/` |

### Files named on this page

| Symbol    | File                                    |
| --------- | --------------------------------------- |
| `main`    | `tooling/reference-config/stand-ins.ts` |
| its tests | `tests/helpers/reference-harness.ts`    |
