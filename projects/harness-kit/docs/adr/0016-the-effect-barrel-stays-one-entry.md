# harness-kit's Effect stays one entry, `/effect`, with no per-module subpaths

- Status: accepted
- Date: 2026-12-02
- Issue: #826 (part of #643)

## Context

A configuration written in code imports Effect from `@microeinhundert/harness-kit/effect`, the one copy of Effect the bin runs on (ADR 0010). That entry is a barrel: an ES module must evaluate every module it re-exports, about 50 of Effect's that only the barrel holds, before the configuration runs. #766 measured the cost at 7.7 % more instructions and 8–10 ms of CPU time on a warm hook; a configuration that imports no Effect pays nothing.

#826 asked whether the kit should export each module as a subpath (`<kit>/effect/Option`, `<kit>/effect/Schema`, and so on), so that a configuration imports only the modules it uses and skips the barrel.

Measured again on this branch (a warm compile cache, `--min-semi-space-size=16` as the hook command passes it, 25 fresh processes, CPU time of `import('dist/effect.mjs')` after `dist/harness-kit.mjs` was loaded, which is the order a configuration imports them in): median 9.4 ms, fastest 8.1 ms, slowest 15.7 ms, at a one-minute load of 11.6 on a 4-core machine. The whole warm verifier hook took 133–153 ms of CPU time in the same hour, so the barrel is about 6 % of it.

## Decision

The kit keeps `/effect` as its one Effect entry and adds no per-module subpath exports.

## Considered options

- **Per-module subpaths (`./effect/<Module>`).** Rejected. The saving is at most the 9 ms above, and only for a configuration that imports `/effect` and only the modules it names: the modules a typical Policy uses (`Effect`, `Option`, `Duration`, `Schema`) are already loaded by the kit's own entry, so what is saved is the barrel's other modules, and a configuration that uses many modules saves less. The repository's own `harness.config.ts` imports no Effect, so it gains nothing. The cost is a public surface of one entry per Effect module (over a hundred), each with its bundle entry, its declaration file and its docs, a test that keeps them equal to the Effect version the kit bundles, and a change to this list whenever Effect adds or renames a module (the pinned version moves with every Effect upgrade). A wildcard `exports` pattern does not remove it, since the bundler still needs an entry per module for the file to exist.
- **Deferring the barrel's modules.** Rejected in #766: it would change when Effect's modules run, and their evaluation order is what an ES module's imports guarantee.
- **Doing nothing and writing nothing down.** Rejected: the question comes back with every startup measurement, so the numbers and the reason are recorded here.

## Consequences

- A configuration that wants to skip the barrel's cost imports no Effect from the kit; the cost stays 8–10 ms per warm hook for one that does, and [the startup page](../../packages/harness-kit/docs/bin.md) lists it with the measured figure.
- Reopen the decision when a measurement shows the barrel above about 15 ms (a tenth of the budget), when Effect itself ships its modules in a form that a bundle can share without a re-export module, or when a configuration of the kit's users asks for one module only.
