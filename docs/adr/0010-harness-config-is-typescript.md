# A harness is configured in TypeScript, with JSON accepted

- Status: accepted
- Date: 2026-11-30
- Issue: #644 (part of #643)

## Context

The reference harness's spec configures everything in one `harness.yaml`. harness-kit has two layers: a typed library of Policies, and a config layer that is data over it. Users who need more than the config expresses write their own Policies.

## Decision

A harness is configured in `harness.config.ts`, whose default export is built with `defineConfig(…)` and decoded by Schema when loaded. The same Schema decodes a `harness.config.json`. There is no YAML.

## Considered options

- **YAML, as the spec has it.** Rejected: a new parser dependency that no package here uses, untyped presets, and no way to put a custom Policy beside the entries that configure the built-in ones.
- **JSON only.** Rejected as the main form: no types while writing, and custom Policies would all have to be executables.

## Consequences

- Node's type stripping loads the config, so the minimum is the Node this repository pins (26).
- Presets are plain values users spread and override.
- JSON stays available for configs written by tools or by people who write no code.
