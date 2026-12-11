# Reference configuration

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the reference configuration rebuilds the old reference harness from the kit's own Policies, with stand-in names. It proves the kit covers what the harness did.

## A reference configuration reproduces the reference harness

`tooling/reference-config/` is a configuration that rebuilds the reference harness of `projects/harness-kit/docs/reference-harness/` from the kit's own constructors, every primitive in v1 scope (`spec.md` §3: P1, P2, P4–P16, P18 and P20), with stand-in names only (the shared branches `main`, `next` and `preview`, the deploy branches `preview/*`, the tracker project `PROJ`, the second cluster CLI `opsctl`). Its entry is `reference-harness.ts`, which spreads the entries of `session-policies.ts` (P1, P2, P10, P20), `command-policies.ts` (P4), `guard-policies.ts` (P5–P9) and `hand-off-policies.ts` (P11–P16) and takes its project catalog from `projects.ts` (P18's gates come from the catalog's kind and the configuration's `gates.derived`).

The folder is kept whole, as a plugin's is: every relative path in it is relative to the folder, so a team copies it, puts its rules below `rules/always/`, `rules/stacks/<stack>/` and `rules/groups/<group>/` and its forge and tracker below `adapters/forge` and `adapters/tracker` (executables of the protocol of [External Policies and adapters](protocol.md); `{ use: 'github', options }` or `{ use: 'jira', options }` puts the kit's own in their place), and runs it with `--config <folder>/reference-harness.ts`. The kit's own `self-protection` covers the reference's settings write by the editing tools; the reference's command guards (P4–P6, P8, the shell writes of P7, P15 and P16) have no counterpart, since the kit reads no Bash command (#1911).

`tests/tooling/reference-config/` proves it through the kit's own seams: `loadConfig` loads and validates the folder, copied beside stand-in adapters (a shell script that answers each operation from a JSON file), and finds a Policy of every constructor that reproduces a reference primitive; `runHook` of `@microeinhundert/harness-kit/testing` answers a representative call per primitive in a clone named `web-app` with the decision the inventory describes (`reference-harness.session.test.ts` P1, P2, P10, `reference-harness.hand-off.test.ts` P11–P14), and `resolveGates` resolves the gates (P18). The coverage matrix names these tests beside each entry they reproduce.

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
