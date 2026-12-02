# Reference harness

The measure for `@microeinhundert/harness-kit` (#643): an inventory of a real agent harness used in another project, and a spec that maps every one of its hooks and scripts onto generic primitives. harness-kit is done when it can be configured to fully replace this harness.

- [`spec.md`](spec.md): the synthesis. The engine contract (§2), the primitives P1–P20 (§3), the adapter operations (§4), the domain recipes (§5), the maintenance commands (§6), the coupling to remove (§7) and the known gaps not to copy (§8).
- [`inventory/`](inventory/): one entry per hook and script, with its behaviour, inputs, outputs and the edge cases its tests prove. Those edge cases are harness-kit's regression list, tracked by the coverage matrix (#665).

The files keep their content as written; only the workspace formatter has realigned them. The names in them (the project, its CLIs, boards, branches, field ids and companies) describe that one harness and are reference only: nothing in harness-kit names them, and its tests use neutral stand-in values. Do not edit these files to describe harness-kit; its own design lives in #643 and in `docs/adr/0008`–`0012`.
