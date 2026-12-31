---
name: architecture-hardening
description: "Audit and harden a project's architecture in closed, verified waves: shared primitives (DRY), explicit typed state machines with single owners, functional core and imperative shell, concurrency and lifecycle races, TLA+, Lean 4 and property/chaos verification wired to production code, house-rule ratchets, dead code, and test/CI speed. Takes a scope: `branch` (the current branch's changes against main, the default) or `codebase` (every workspace package)."
disable-model-invocation: true
---

# Architecture hardening

Reduce the architectural entropy of the scope you were given, without breaking product behaviour or an external contract (RPC, HTTP, the store's schema, plugin manifests, MCP tools). Design the architecture the product should have, knowing its real requirements and edge cases, then converge on it through small, verified refactors.

## Scope

- **`branch`** (the default): the files changed on the current branch, plus what they call and what calls them (`codegraph_explore`). Findings outside that set go into issues. It is one **wave**, on the branch you are on.
- **`codebase`**: every workspace, ranked by user impact: applications, then shared UI packages, then tooling. Phase 0's map goes on the issue, and [the planning session](../../agents/orchestrator.md) turns it into a spec with a ticket per wave.

A wave is one ticket, built as [Work tracking](../../../docs/agents/work-tracking.md) says. The repository's own instructions, conventions and playbooks win over this skill; record a disagreement in the decision log.

## The eight properties

1. **Explicit state machines, single owners, strong types.** Every persisted status and every multi-step flow has one owner module that holds its transition table or a total pure reducer; nothing else writes that status. Coupled booleans become one tagged union, so that illegal combinations cannot be written.
2. **Functional core, imperative shell.** Transitions, rules, planners, recovery logic and codecs are pure: no services, no I/O, no SDK. Components and entry points read input, call the core and do the writes at the edge.
3. **DRY through shared primitives, under the deletion test.** Where N places repeat the same flow, lift one typed primitive, migrate every caller and delete the old path in the same batch. For every abstraction, wrapper, flag and compatibility layer, ask: _if this layer is deleted, does complexity disappear, or does it spread to the callers?_
4. **One source of truth, generated, never copied.** Every enum, error code, transition table, cap and contract lives in one place, usually a Schema, and the rest is derived from it. CI fails when a derived copy drifts.
5. **Deep modules and locality of change.** One domain rule changes in one module. No circular imports, mutable module state or hidden side effects ([`codebase-design`](../codebase-design/SKILL.md)).
6. **Concurrency, races and clean lifecycles.**
   - **Server and store.** Read in the store's documentation which isolation, locks and transactions it offers, and hold across instances only what the store holds. Without a lock or transaction, serialize a write with a compare-and-swap whose returned rows say whether the transition happened, a uniqueness constraint, one atomic statement, or an idempotency key.
     - Emit side effects after the write succeeds, and only when a transition happened.
     - Leave hot reads unlocked and free of writes, join cold loads in a single flight, bound every query, and compare times on the server's clock.
   - **Client.** Every request, fiber, timer and listener is scoped, so that reset and unmount cancel it. A double submit starts no second write, a late response overwrites no newer state, and no combination of state leaves a user stuck.
7. **Architecture you can enforce: ratchets.** What keeps entropy out is a house rule ([how to add one](../../../packages/oxlint-config/docs/adding-a-rule.md)) or a Check, never prose. Existing violations are fixed in the same sweep; where that takes more than a wave, the rule ships with a list of exempt files that can only shrink, a reason per entry. Extend the `workspace-boundaries` Check and `packages/architecture-lint/` for imports across layers.
8. **Evidence over confidence.** Pin a risky flow's behaviour with characterization tests before you touch it. Before you delete a path, a flag or an odd branch, find its callers: static and dynamic imports, the route table, RPC and MCP registrations, configuration, and the plugin's skills.

## Formal verification (only where it pays)

Do not formalize CRUD, and never write a model that production code does not feed.

- **TLA+, for interleavings unit tests never reach**: concurrent writes to one record, duplicated or reordered callbacks, work deferred past the response, retries, recovery across tabs. A model lives in its package's `tooling/models/` and runs with [everystate](../../../docs/agents/tools.md#everystate); `BuildLock.tla` of `packages/bundle-freshness` is an exemplar.
  - Every spec has a broken variant (`<Module><Variant>.cfg`) that reproduces a real failure and must fail in CI, since a spec whose configurations only pass can be true vacuously.
  - Never fold a check-then-act into one atomic action unless the code serializes it. Write down each assumption that narrows the model.
  - The header of a `.tla` names the source files it models. A change to one of them changes the model first, or the pull request says why it still holds.
- **Lean 4 (`decide`), for finite tables**: totality of a decision matrix, disjoint partitions of statuses, transition invariants. Prove only over tables a script exports from production source, with a drift check in CI. Lean is not installed: the first wave that needs it brings a pinned toolchain in a pull request of its own.
- **Property tests** over the production Schemas (`it.prop`) for reducers, planners, codecs and comparators.
- **Chaos tests**: latency, reordering, interruption, 5xx and HTML error bodies, missing fields, clock skew, several tabs, on `TestClock` and layers. Assert that no user ends up stuck: no endless spinner, no blank screen, no two views that contradict each other.

## Phases

### Phase 0: map before editing

Keep the map in a comment on the issue:

1. Which subsystems are live and user-facing, and which are dormant.
2. Every persisted status, and every file that writes it.
3. Duplicated flows, multi-step state machines and ladders of booleans.
4. The store's hotspots: writes nothing serializes, read-spread-write of JSON, unbounded queries, cache stampedes, effects emitted before the write.
5. The client's hotspots: unscoped fibers, timers and listeners, double submits, errors hidden behind loading.
6. The cost of tests and CI: slow suites, real sleeps, duplicate passes, missing caching.

In parallel, run the `effect-auditor` in hardening mode on the same scope. Put its findings in the map under their tags, ranked with your own, and its hardening candidates as questions to settle.

### Phases 1 to 4

1. **Primitives, ownership, concurrency**: lift the high-return primitives, route every stateful write through its owner, fix the order of side effects.
2. **Pure reducers and typed contracts**: total reducers with property tests; loading never masks an error, an empty or an offline state; sibling views derive from one source.
3. **Formalize, simulate, ratchet**: specs with their broken variants, chaos suites, and the house rule that locks in each invariant.
4. **Delete and speed up**: exports with no callers, real sleeps, duplicate passes. A change to the CI workflows is a pull request of its own.

## The loop for each wave

```text
Rank the highest-impact entropy in scope
  → verify callers, contracts and live use
  → pin behaviour with characterization tests
  → build the owner, primitive, pure core or fix
  → migrate every caller and delete the old path
  → add the proof, spec or suite, and the house rule
  → verify
  → review: effect-auditor, then a cold adversarial review
  → fix every confirmed finding and verify again
  → update the decision log and open the pull request
```

**Verify** with the ticket's checks, `npm run test:model-checks` of a package whose modelled code changed, and `npm run test:browser` for a change visible in the UI.

**Review** in two steps that do not overlap:

- The `effect-auditor` in hardening mode, on the wave's diff as a file, with the wave's property and the checkout. Check each of its claims against the installed source, since it can be wrong. A finding visible in the syntax tree becomes the wave's house rule; a candidate becomes a test, a spec or an issue.
- Then Claude Code's `code-review` skill, and these five lenses, held against the diff yourself:
  1. **Concurrency, locking and performance.** Can an interleaving, a retry or a partial failure corrupt state or drop an update? Does a hot read gain a write or a lock?
  2. **Boundaries, types and clocks.** Unknown literals, `null`, casing, inexact numbers, skew, timeouts, 5xx.
  3. **UI stuck states and lifecycle.** Can an error, a cold reload, a rapid retry or a second tab trap a user? Can a stale response win?
  4. **Honesty of the formal specs.** Does each broken variant fail for the intended reason, and is the model as atomic as the code?
  5. **DRY, legibility and restraint.** Is the code really simpler, or over-abstracted?

## Guardrails

- Do not rename directories without removing complexity, trade legibility for line count, or merge concepts whose domain meanings differ.
- The decision log is in the issue's `## Session` comment and goes into the pull request's body, in three buckets: confirmed bugs fixed, each with its root cause and its regression test or proof; cleanups that preserve behaviour; and ambiguous product changes, which are the owner's ([When to ask](../../../docs/agents/work-tracking.md#when-to-ask)).
- Give the exact commands and counts of what ran, and say plainly what could not run.
- Mark a high-risk pull request in its body: authentication, credentials, data deletion, schema migrations, CI workflows, release. Beside the usual parts, each body states the net lines changed, the deploy order and the risks.
