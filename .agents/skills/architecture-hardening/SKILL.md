---
name: architecture-hardening
description: "Audit and harden a project's architecture in closed, verified waves: shared primitives (DRY), explicit typed state machines with single owners, functional core and imperative shell, concurrency and lifecycle races, TLA+, Lean 4 and property/chaos verification wired to production code, house-rule ratchets, dead code, and test/CI speed. Takes a scope: `branch` (the current branch's changes against main, the default) or `codebase` (every workspace package)."
disable-model-invocation: true
---

# Architecture hardening

Own the reduction of architectural entropy in the scope you were given. Lift duplicated logic into shared primitives. Make implicit state machines explicit and typed. Push I/O to the edges. Fix concurrency and lifecycle races. Back critical flows with machine-checked invariants. Delete dead weight. Speed up tests and CI. Do all of this without breaking product behaviour or any external contract: the RPC and HTTP contracts, the D1 schema, the plugin manifests and the MCP tools.

Treat today as day one of the product, except that you already know its real requirements, edge cases and production constraints. Design the architecture it should have, then converge on it through small, safe, verified refactors.

## Scope

The argument picks the scope.

- **`branch`** (the default): the files changed on the current branch, `git diff --name-only $(git merge-base HEAD origin/main)`, plus what they call and what calls them. Get those with `npx codegraph impact` or the `codegraph_explore` tool. Findings outside that set go into issues, not into this change.
- **`codebase`**: every package listed in the root `AGENTS.md`, ranked by user impact. Start with the applications, then the shared UI packages, then the tooling packages.

Work in an isolated git worktree off `main`:

```sh
git worktree add <scratchpad>/hardening/<wave> -b hardening/<wave> origin/main
```

Run one `npm install` at a time across checkouts, because concurrent installs have corrupted the main checkout's `node_modules`. Continue wave by wave until every high-impact target converges or the runtime budget runs out.

## Rules this skill does not override

Read these before the first edit. Where this skill and one of them disagree, the repository wins. Record the disagreement in the decision log.

- The root `AGENTS.md`, including work tracking, majority convention then sweep then house rule, and the `effect-auditor` review of every Effect change.
- `docs/conventions.md` with every reference in `docs/conventions/`, and the `AGENTS.md`, `CONVENTIONS.md` and `ARCHITECTURE.md` of the project the scope lies in.
- The [`effect`](../effect/SKILL.md) and [`effect-ui`](../effect-ui/SKILL.md) playbooks.
- `.agents/rules/`, and the project's own `.agents/skills/` and `.agents/rules/` in `projects/<project>/`.

Use the vocabulary of [`codebase-design`](../codebase-design/SKILL.md) (deep modules, seams). Use [`dont-repeat-yourself`](../dont-repeat-yourself/SKILL.md) for lifting a concept, [`tdd`](../tdd/SKILL.md) at the seams, and [`refactor-tests`](../refactor-tests/SKILL.md) for the tests you touch.

## The eight properties

1. **Explicit state machines, single owners, strong types.**
   - Every persisted status column and every multi-step async or client flow has one owner module. That module holds the transition table or a total pure reducer, and nothing else writes that status.
   - On the client, the reducer is the component's `update`. The state is a Schema union of tagged members, matched with `Match.tagsExhaustive` or `Match.exhaustive`. Coupled booleans (`isLoading` with `isErrored`, `hasSubmitted` with `busy`) become one discriminated `status`, so illegal combinations cannot be written.
   - Failures are tagged Schema errors in the error channel, never strings. On a hot path, `any`, unchecked casts and stringly typed boundaries become Schemas.
2. **Functional core, imperative shell.**
   - Transitions, rules, planners, eligibility matrices, recovery logic and codecs are pure functions with no Effect services, no I/O and no SDK.
   - RPC handlers, HTTP routes, Worker entry points and components only read input, call the core, and do the writes and effects at the edge. In a project's applications, the core lives in a slice's `model/` and the shell in its `api/` and `client/`, as the project's ARCHITECTURE.md lays out.
3. **DRY through shared primitives, under the deletion test.** When N routes, slices or components repeat the same loader, lifecycle, persistence, retry or state-machine code, lift one typed primitive. Do not patch N copies.
   - For every abstraction, wrapper, re-export, flag and compatibility layer, ask: _if this layer is deleted, does complexity disappear, or does it spread to the callers?_ Keep it only if it hides real complexity or serves verified live callers or contracts.
   - Each batch closes the loop: build the owner or primitive, migrate every caller, delete the old path. Aim for fewer lines than before.
4. **One source of truth, generated, never copied.** Every enum, error code, transition table, cap and contract lives in one place, usually a Schema.
   - Everything downstream is derived from it: `Schema.Type`, the literals of a `Schema.Literals`, the RPC group, and the generated tables for Lean or TLA+. CI fails when a derived copy drifts.
   - Exported constants do not depend on the environment. Pure defaults are kept apart from `Config` overrides read at runtime.
5. **Deep modules and locality of change.** One domain rule changes in one module, not five copies spread across the Worker, the client, the plugin and the tests. Remove circular imports, mutable module state and hidden side effects. Prefer obvious code to clever indirection.
6. **Concurrency, races and clean lifecycles.**
   - **Worker and D1.** D1 has no row locks, no advisory locks and no interactive transactions (`house/no-sql-transaction`). Serialize a write with one of:
     - a compare-and-swap `UPDATE … WHERE status IN (…) … RETURNING`, reading the returned rows to learn whether the transition happened, as `sql-compositions.ts` does with `body = ${row.body}`;
     - a unique constraint with `ON CONFLICT`;
     - a single atomic statement, or a `batch`;
     - an idempotency key.

     Leave hot read paths unlocked and free of writes. Deduplicate cold caches with a single flight. Emit side effects (events, `waitUntil` work, notifications) after the write succeeds, and only when a transition actually happened. Bound every query. Compare times on the server clock.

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
     - the model-sync check (see "Formal verification").
8. **Evidence over confidence.**
   - Before touching a risky flow, pin its current behaviour with characterization tests.
   - Before deleting a "legacy" path, flag or odd branch, verify its callers read-only, including static references, dynamic imports, routes in the route table and the app shell, RPC and MCP registrations, configuration, and the plugin's skills.

## Formal verification (only where it pays)

Do not formalize CRUD, and never write a model that production code does not feed. No formal tooling exists in the repository yet. The first wave that needs it adds a workspace package for it, laid out like the other small packages (any small package of a project is one example). That package holds:

- specs, configs and Lean sources;
- the export script;
- the toolchains, pinned by SHA-256;
- one Turbo task that runs TLC, Lean and the drift checks.

Read the installed Turborepo docs before you register the task (see the root `AGENTS.md`). Installing Java or Lean in CI changes the CI workflows. That is a high-risk change: it goes in its own pull request and waits for human approval.

### TLA+ (TLC): interleavings that unit tests never reach

Use it for:

- concurrent writes to one record, counter, quota or workflow;
- duplicated or out-of-order callbacks that race a D1 write;
- `waitUntil` work that runs after the response;
- retries and idempotency;
- multi-tab and reconnect recovery.

Rules:

- Every spec has at least one `*_Buggy*.cfg` that reproduces a real failure and must fail in CI. A spec whose configurations only pass can be true vacuously. Each buggy config cites the bug, test or invariant it guards.
- Model honestly. Never fold a check-then-act into one atomic action unless the code really serializes it, by a single statement, a unique constraint or a compare-and-swap. Write down every assumption that narrows the model.
- Every `.tla` header declares `Models: <source files>`. The model-sync check fails a change that edits a modelled file without its spec, unless a commit carries the trailer `Model-unchanged: <reason>`.
- Pin `tla2tools.jar` by SHA-256 and cache it.

### Lean 4 (`decide`): finite tables

Use it for:

- totality and exhaustiveness of decision and eligibility matrices;
- disjoint, complete partitions of statuses;
- the soundness and precedence of mapping external statuses to internal ones;
- transition-table invariants: terminal states have no exits, progress is monotonic, comparators are symmetric or antisymmetric.

Prove only over tables that a script exports from production source into `Generated.lean`, with a drift check in CI. Never transcribe a table by hand. Pin `lean-toolchain` and cache the toolchain by SHA-256.

### Property and chaos tests

Formal specs prove the model; property and chaos tests prove the implementation.

- **Properties.** Use `it.prop` of `@effect/vitest`, with Schemas as the arbitraries, as the existing suites do. Test pure reducers, planners, codecs and comparators for idempotency, monotonicity, conservation, bounds, round-trips and the absence of illegal states.
- **Chaos.** Inject latency, out-of-order responses, interruption, 5xx and HTML error bodies, timeouts, cold reloads, missing or unknown fields, clock skew and multi-tab races. Use `TestClock`, `TestHost` and the layers in `tests/helpers/`, never real sleeps.
  - Assert that no user ends up stuck: no endless spinner, no blank screen, no dead call to action, and no two views that contradict each other.

## Phases

### Phase 0: map before editing

Keep the map in the working log, outside the repository. It covers:

1. Which subsystems are live and user-facing, and which are dormant, ranked by user impact. Check the route table, the RPC and MCP groups and the plugin's skills.
2. Every persisted status column, from the D1 migrations, and every file that writes it.
3. Duplicated flows, multi-step state machines and boolean ladders.
4. Worker and D1 hotspots:
   - writes without a compare-and-swap or constraint;
   - read-spread-write of JSON;
   - unbounded queries;
   - cache stampedes;
   - effects emitted before the write;
   - clock skew.
5. Client lifecycle hotspots: unscoped fibers, timers and listeners; double submits; errors hidden behind loading states.
6. Test and CI cost: slow suites (run `--reporter=verbose` per package), real sleeps, duplicate lint or build passes, missing Turbo caching, missing sharding in `.github/workflows/`.

`codegraph_explore` answers most of these in one call each. Ask it before you grep.

In parallel, run `effect-auditor` in hardening mode on the same scope. For `codebase`, give it the applications first. Its hardening section audits the Effect side of items 2 to 6:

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

Add TLA+ specs (`_Fixed` plus `_Buggy*`) and Lean proofs over exported tables where finite tables exist. Add the property and chaos suites, and the house rules that lock in each invariant.

### Phase 4: delete dead code, speed up tests and CI

- Delete files and exports confirmed to have zero callers.
- Replace a brute-force table test only when a Lean proof over the exported table fully covers it. Keep the tests that exercise wiring, I/O or error shapes.
- Replace real sleeps with `TestClock`.
- Cache, shard, and remove duplicate passes. Workflow changes are high-risk, as above.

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
  → update the decision log, the issue and the pull request; repeat
```

### Tracking

Each wave is one issue, with its acceptance criteria as task-list boxes and a triage label. It gets its own branch off `main` and its own pull request, opened as soon as the wave verifies, following the root `AGENTS.md`. Open a new issue for each finding outside the wave.

### Verification

Run the ticket's checks of `docs/agents/work-tracking.md`, and these where they apply, and report the exact output; CI runs the root check on the wave's pull request:

- `npx turbo run build --filter=<package>`;
- the formal task, once it exists;
- `npm run test:browser` from the application's folder, for any change visible in the UI.

The host can be overloaded. Rerun a single timeout before you call it a failure, and say that you reran it.

### Review

Every change to Effect code goes to `effect-auditor` in hardening mode, scoped to the wave's diff. It runs no git, so write the diff to a file and tell it the wave's target property, for example "hardening, property 6, the diff in `<scratchpad>/wave-3.diff`, the files in `<worktree>`".

- Fix each finding that does not hold or holds only partly.
- Check every claim against the installed source, because the auditor can be wrong.
- File each fix in the decision log under the finding's property tag.
- A finding the auditor marks as visible in the syntax tree becomes the wave's house rule.
- A hardening candidate either becomes a test or spec in this wave, or becomes an issue.

The cold reviewer comes after the auditor's findings are fixed, so the two reviews do not overlap.

Then start a fresh read-only reviewer (the Agent tool, `general-purpose`). Give it only the diff range and these five lenses. Do not give it your reasoning.

1. **Concurrency, locking and performance.** Can an interleaving, retry, partial failure or out-of-order event corrupt state or drop an update? Does a change add a write or a lock to a hot read?
2. **Boundaries, types and clocks.** Check unknown literals, `null`/`undefined`, casing, float against exact numeric comparisons, skew, timeouts and 5xx.
3. **UI stuck states and lifecycle.** Can loading, error, cold reload, rapid retry, navigation or multiple tabs trap a user? Does a fiber, timer or listener leak? Can a stale response win?
4. **Honesty of the formal specs.** Are the tables generated from real code? Does each `_Buggy` config fail for the intended reason? Does the model's atomicity match the code's?
5. **DRY, legibility and restraint.** Is the code really simpler? Check for over-abstraction, circular imports, dead code left behind, and drift from the conventions.

## Guardrails

- Do not over-abstract. Do not rename directories without removing complexity. Do not trade legibility for line count, and do not merge concepts whose domain meanings differ.
- Keep a decision log, `decisions-and-risks.md`, beside the worktree and outside the repository. It has three buckets:
  1. Confirmed bugs fixed, each with its root cause and the regression test or proof.
  2. Structural and DRY cleanups that preserve behaviour.
  3. Ambiguous product changes and deferred items that need human sign-off. Each one also becomes an issue labelled `ready-for-human`. Keep moving on independent waves.

  The pull request bodies carry the log; the repository does not.

- Never fabricate verification. Report the exact commands and counts: tests, theorems, TLC configs and states, house rules and allowlist sizes, timings. Say plainly what could not run.
- Never merge. Leave every pull request for a human, and mark the high-risk ones in their body: authentication and connections, credentials, data deletion, D1 migrations, CI workflows and release. Each pull request body has:
  - an architecture summary;
  - net lines changed and metrics;
  - the deploy order;
  - the risks;
  - a verification table.
