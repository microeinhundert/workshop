---
name: architecture-hardening
description: "Audit and harden a project's architecture in closed, verified waves: shared primitives (DRY), explicit typed state machines with single owners, functional core and imperative shell, concurrency and lifecycle races, TLA+, Lean 4 and property/chaos verification wired to production code, house-rule ratchets, dead code, and test/CI speed. Takes a scope: `branch` (the current branch's changes against main, the default) or `codebase` (every workspace package)."
disable-model-invocation: true
---

# Architecture hardening

Own the reduction of architectural entropy in the scope you were given. Lift duplicated logic into shared primitives. Make implicit state machines explicit and typed. Push I/O to the edges. Fix concurrency and lifecycle races. Back critical flows with machine-checked invariants. Delete dead weight. Speed up tests and CI. Do all of this without breaking product behaviour or any external contract: the RPC and HTTP contracts, the database schema, the plugin manifests and the MCP tools.

Treat today as day one of the product, except that you already know its real requirements, edge cases and production constraints. Design the architecture it should have, then converge on it through small, safe, verified refactors.

## Scope

The argument picks the scope.

- **`branch`** (the default): the files changed on the current branch, `git diff --name-only $(git merge-base HEAD origin/main)`, plus what they call and what calls them. Get those with `npx codegraph impact` or the `codegraph_explore` tool. Findings outside that set go into issues, not into this change.
- **`codebase`**: every workspace, ranked by user impact. Start with the applications, then the shared UI packages, then the tooling packages.

A **wave** is one ticket, built as [Work tracking](../../../docs/agents/work-tracking.md) says: its session, its branch, its checks, its pull request and its merge.

- **`branch`** is one wave, on the branch you are on.
- **`codebase`** is more than one session's work. Phase 0's map goes on the issue, and [the planning session](../../agents/orchestrator.md) turns it into a spec with a ticket per wave, each built by a session of its own.

## Rules this skill does not override

Read these before the first edit. Where this skill and one of them disagree, the repository wins. Record the disagreement in the decision log.

- The root `AGENTS.md` and the documents it says are due.
- `docs/conventions.md` with every reference in `docs/conventions/`, and the `AGENTS.md` of the project the scope lies in, with its `CONVENTIONS.md` where it has one.
- The [`effect`](../effect/SKILL.md) and [`effect-ui`](../effect-ui/SKILL.md) playbooks.
- `.agents/rules/`, and the project's own skills in `projects/<project>/.agents/skills/`.

Use the vocabulary of [`codebase-design`](../codebase-design/SKILL.md) (deep modules, seams). Use [`dont-repeat-yourself`](../dont-repeat-yourself/SKILL.md) for lifting a concept, [`tdd`](../tdd/SKILL.md) at the seams, and [`refactor-tests`](../refactor-tests/SKILL.md) for the tests you touch.

## The eight properties

1. **Explicit state machines, single owners, strong types.**
   - Every persisted status column and every multi-step async or client flow has one owner module. That module holds the transition table or a total pure reducer, and nothing else writes that status.
   - On the client, the reducer is the component's `update`. The state is a Schema union of tagged members, matched with `Match.tagsExhaustive` or `Match.exhaustive`. Coupled booleans (`isLoading` with `isErrored`, `hasSubmitted` with `busy`) become one discriminated `status`, so illegal combinations cannot be written.
   - Failures are tagged Schema errors in the error channel, never strings. On a hot path, `any`, unchecked casts and stringly typed boundaries become Schemas.
2. **Functional core, imperative shell.**
   - Transitions, rules, planners, eligibility matrices, recovery logic and codecs are pure functions with no Effect services, no I/O and no SDK.
   - Components and every entry point (an RPC handler, an HTTP route, a scheduled job, a queue's consumer, a command) only read input, call the core, and do the writes and effects at the edge. In a project's applications, the core lives in a slice's `model/` and the shell in its `api/` and `client/`.
3. **DRY through shared primitives, under the deletion test.** When N routes, slices or components repeat the same loader, lifecycle, persistence, retry or state-machine code, lift one typed primitive. Do not patch N copies.
   - For every abstraction, wrapper, re-export, flag and compatibility layer, ask: _if this layer is deleted, does complexity disappear, or does it spread to the callers?_ Keep it only if it hides real complexity or serves verified live callers or contracts.
   - Each batch closes the loop: build the owner or primitive, migrate every caller, delete the old path. Aim for fewer lines than before.
4. **One source of truth, generated, never copied.** Every enum, error code, transition table, cap and contract lives in one place, usually a Schema.
   - Everything downstream is derived from it: `Schema.Type`, the literals of a `Schema.Literals`, the RPC group, and the generated tables for Lean or TLA+. CI fails when a derived copy drifts.
   - Exported constants do not depend on the environment. Pure defaults are kept apart from `Config` overrides read at runtime.
5. **Deep modules and locality of change.** One domain rule changes in one module, not five copies spread across the server, the client, the plugin and the tests. Remove circular imports, mutable module state and hidden side effects. Prefer obvious code to clever indirection.
6. **Concurrency, races and clean lifecycles.**
   - **Server and store.** Start from what the store guarantees: read in its documentation which isolation, locks and transactions it offers, and hold across instances of the server only what the store holds, never a lock in one process's memory. The project's lint rules refuse what its platform forbids. Where the store offers no lock or transaction for the write, serialize it with one of:
     - a compare-and-swap: a conditional write that names the state it expects, whose result says whether the transition happened (in SQL, `UPDATE … WHERE status IN (…) … RETURNING` and the rows it returns);
     - a uniqueness constraint, with the conflict handled in the same write;
     - a single atomic statement, or a batch the store applies as one;
     - an idempotency key.

     Leave hot read paths unlocked and free of writes. Deduplicate cold caches with a single flight. Emit side effects (events, work deferred past the response, notifications) after the write succeeds, and only when a transition actually happened. Bound every query. Compare times on the server clock.

   - **Client.** Every request is scoped. Effect UI's `Query` and `Command` interrupt stale work. Any hand-run fiber, timer or listener must be scoped too (`Effect.acquireRelease`, `FiberHandle`), so that reset and unmount cancel it.
     - A double submit cannot start a second write.
     - A late response cannot overwrite newer state.
     - No combination of state leaves a user stuck.
7. **Architecture you can enforce: ratchets.** Never rely on prose to keep entropy out. A ratchet here is a house rule in `packages/oxlint-config/src/app/lint/` with a RuleTester suite, enforced at zero warnings.
   - Existing violations are fixed in the same sweep. When a sweep cannot finish in one wave, the rule ships with a per-file allowlist that can only shrink, with a reason per entry, in the package's lint configuration (the package's exemptions list, with a reason per entry).
   - Cross-layer imports are already checked by `turbo boundaries` and the applications' hexagonal-architecture lint rules (`packages/architecture-lint/`). Extend those; do not add a second mechanism. Candidates:
     - a rule against writes to a status column outside its owner;
     - a rule against read-spread-write of JSON columns;
     - a rule against hand-copied literal unions where a Schema exists;
     - a Check that fails a change to a modelled file without its spec (see [TLA+](#tla-interleavings-that-unit-tests-never-reach)).
8. **Evidence over confidence.**
   - Before touching a risky flow, pin its current behaviour with characterization tests.
   - Before deleting a "legacy" path, flag or odd branch, verify its callers read-only, including static references, dynamic imports, routes in the route table and the app shell, RPC and MCP registrations, configuration, and the plugin's skills.

## Formal verification (only where it pays)

Do not formalize CRUD, and never write a model that production code does not feed.

### TLA+: interleavings that unit tests never reach

A model lives in its package's `tooling/models/` and is checked with [everystate](../../../docs/agents/tools.md#everystate) by the package's `test:models` task; `BuildLock.tla` of `packages/bundle-freshness` is an exemplar.

Use it for:

- concurrent writes to one record, counter, quota or workflow;
- duplicated or out-of-order callbacks that race a write;
- deferred work that runs after the response;
- retries and idempotency;
- multi-tab and reconnect recovery.

Rules:

- Every spec has at least one broken variant (`<Module><Variant>.cfg`) that reproduces a real failure and must fail in CI. A spec whose configurations only pass can be true vacuously. Each variant cites the bug, test or invariant it guards.
- Model honestly. Never fold a check-then-act into one atomic action unless the code really serializes it, by a single statement, a unique constraint or a compare-and-swap. Write down every assumption that narrows the model.
- Every `.tla` header names the source files it models. A change to one of them changes the model first, or the pull request says why the model still holds.

### Lean 4 (`decide`): finite tables

Lean is not installed here. The first wave that needs it brings its toolchain, with `lean-toolchain` pinned and the download checked by SHA-256, in a pull request of its own, since it changes the CI workflows. Use it for:

- totality and exhaustiveness of decision and eligibility matrices;
- disjoint, complete partitions of statuses;
- the soundness and precedence of mapping external statuses to internal ones;
- transition-table invariants: terminal states have no exits, progress is monotonic, comparators are symmetric or antisymmetric.

Prove only over tables that a script exports from production source into `Generated.lean`, with a drift check in CI. Never transcribe a table by hand.

### Property and chaos tests

Formal specs prove the model; property and chaos tests prove the implementation.

- **Properties.** Use `it.prop` of `@effect/vitest`, with Schemas as the arbitraries, as the existing suites do. Test pure reducers, planners, codecs and comparators for idempotency, monotonicity, conservation, bounds, round-trips and the absence of illegal states.
- **Chaos.** Inject latency, out-of-order responses, interruption, 5xx and HTML error bodies, timeouts, cold reloads, missing or unknown fields, clock skew and multi-tab races. Use `TestClock`, `TestHost` and the layers in `tests/helpers/`, never real sleeps.
  - Assert that no user ends up stuck: no endless spinner, no blank screen, no dead call to action, and no two views that contradict each other.

## Phases

### Phase 0: map before editing

Keep the map in a comment on the issue. It covers:

1. Which subsystems are live and user-facing, and which are dormant, ranked by user impact. Check the route table, the RPC and MCP groups and the plugin's skills.
2. Every persisted status column, from the schema migrations, and every file that writes it.
3. Duplicated flows, multi-step state machines and boolean ladders.
4. Hotspots of the runtime and the store:
   - writes nothing serializes: no lock or transaction, no compare-and-swap, no constraint;
   - read-spread-write of JSON;
   - unbounded queries;
   - cache stampedes;
   - effects emitted before the write;
   - clock skew.
5. Client lifecycle hotspots: unscoped fibers, timers and listeners; double submits; errors hidden behind loading states.
6. Test and CI cost: slow suites (run `--reporter=verbose` per package), real sleeps, duplicate lint or build passes, missing Turbo caching, missing sharding in `.github/workflows/`.

`codegraph_explore` answers most of these in one call each. Ask it before you grep.

In parallel, run the `effect-auditor` in hardening mode on the same scope. For `codebase`, give it the applications first. Its hardening section audits the Effect side of items 2 to 6:

- state and ownership;
- shared mutable state;
- forks and scopes;
- single flight;
- hand-copied types;
- real sleeps in tests.

Each finding arrives tagged with a property and a lens. Put them in the map. Rank them with your own hotspots, and file the ones its "Hardening candidates" section raises as questions to settle.

### Phase 1: primitives, ownership, concurrency

- Lift the high-return primitives, fixing systemic bugs once at the root.
- Route every stateful write through its owner, with a transition check and a compare-and-swap.
- Fix the ordering of side effects and the bugs at external edges.

### Phase 2: pure reducers, typed contracts, no user stuck

- Turn component boolean ladders into total `update` reducers and derived views over tagged unions, and cover them with property tests.
- Make sure loading never masks error, empty or offline states.
- Make sibling views derive from one source.
- Replace hand-copied unions and error codes with the Schema's.

### Phase 3: formalize, simulate, ratchet

Add TLA+ specs with their broken variants, and Lean proofs over exported tables where finite tables exist. Add the property and chaos suites, and the house rules that lock in each invariant.

### Phase 4: delete dead code, speed up tests and CI

- Delete files and exports confirmed to have zero callers.
- Replace a brute-force table test only when a Lean proof over the exported table fully covers it. Keep the tests that exercise wiring, I/O or error shapes.
- Replace real sleeps with `TestClock`.
- Cache, shard, and remove duplicate passes. A change to the workflows is high-risk: it goes in a pull request of its own.

## The loop for each wave

```text
Rank the highest-impact entropy in scope
  → verify callers, contracts and live use
  → pin behaviour with characterization tests
  → build the owner, primitive, pure core or fix
  → migrate every caller and delete the old path
  → add the proof, spec or property/chaos suite, and the house rule
  → verify
  → review: effect-auditor, then a cold adversarial review
  → fix every confirmed finding and verify again
  → update the decision log and open the pull request
```

### Verification

Run the ticket's checks of [Work tracking](../../../docs/agents/work-tracking.md), and these where they apply, and give the exact output in the pull request:

- `npx turbo run build --filter=<package>`;
- `npm run test:models` of a package whose modelled code changed;
- `npm run test:browser` from the application's folder, for any change visible in the UI.

The host can be overloaded. Rerun a single timeout before you call it a failure, and say that you reran it.

### Review

Every change to Effect code goes to the `effect-auditor` in hardening mode, scoped to the wave's diff. It runs no git, so write the diff to a file and tell it the wave's target property, for example "hardening, property 6, the diff in `<scratchpad>/wave-3.diff`, the files in `<worktree>`".

- Fix each finding that does not hold or holds only partly.
- Check every claim against the installed source, because the auditor can be wrong.
- File each fix in the decision log under the finding's property tag.
- A finding the auditor marks as visible in the syntax tree becomes the wave's house rule.
- A hardening candidate either becomes a test or spec in this wave, or becomes an issue.

The cold review comes after the auditor's findings are fixed, so the two do not overlap: Claude Code's own `code-review` skill at its default level, on the wave's diff. Then hold the diff against these five lenses yourself.

1. **Concurrency, locking and performance.** Can an interleaving, retry, partial failure or out-of-order event corrupt state or drop an update? Does a change add a write or a lock to a hot read?
2. **Boundaries, types and clocks.** Check unknown literals, `null`/`undefined`, casing, float against exact numeric comparisons, skew, timeouts and 5xx.
3. **UI stuck states and lifecycle.** Can loading, error, cold reload, rapid retry, navigation or multiple tabs trap a user? Does a fiber, timer or listener leak? Can a stale response win?
4. **Honesty of the formal specs.** Are the tables generated from real code? Does each broken variant fail for the intended reason? Does the model's atomicity match the code's?
5. **DRY, legibility and restraint.** Is the code really simpler? Check for over-abstraction, circular imports, dead code left behind, and drift from the conventions.

## Guardrails

- Do not over-abstract. Do not rename directories without removing complexity. Do not trade legibility for line count, and do not merge concepts whose domain meanings differ.
- Keep the decision log in the issue's `## Session` comment, and carry it into the pull request's body. It has three buckets:
  1. Confirmed bugs fixed, each with its root cause and the regression test or proof.
  2. Structural and DRY cleanups that preserve behaviour.
  3. Ambiguous product changes. They are the owner's: finish what does not hang on them, then ask on the issue ([When to ask](../../../docs/agents/work-tracking.md#when-to-ask)).
- Never fabricate verification. Give the exact commands and counts: tests, theorems, models and their states, house rules and allowlist sizes, timings. Say plainly what could not run.
- Mark a high-risk pull request in its body: authentication and connections, credentials, data deletion, schema migrations, CI workflows and release. Each pull request body has:
  - an architecture summary;
  - net lines changed and metrics;
  - the deploy order;
  - the risks;
  - a verification table.
