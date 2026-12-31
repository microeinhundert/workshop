# The build lock and the staged build

Read this before changing `build-lock*.ts`, `staged-build.ts` or the model `tooling/models/BuildLock.tla`, which changes with them ([Tools of an agent](../../../docs/agents/tools.md#everystate)). The comments in those modules say how each step works; this is what they hold together.

- **One lock for every build.** The build lock `dist.lock` is the one every kit's `pretest` step and global setup take around the build they start, and so does every kit's build. So a direct `npm run build`, the root's build and a test run never swap `dist/` at once.
  - A docs app takes it in its `pretest` step alone: steps that start at once build the site once, but its direct `npm run build` takes no lock.
- **A build takes its parent's lock over.** It inherits the token (`BUNDLE_FRESHNESS_BUILD_LOCK_TOKEN`, trusted only while the lock names it) and writes its own process id into the record, so that the lock stays held if the parent is killed.
- **`dist/` changes in one step.** A build writes into a folder beside `dist/`, checks that the lock is still its own and only then swaps the bundle in, the swap alone uninterruptible.
- **The lock is removed, taken over or rewritten only under its guard**, `dist.lock.takeover`, so a take-over moves the lock it judged and no other. A guard whose holder lives on this host is never broken by age, so a holder that stalls keeps it.
- **A socket mutex covers the breaking of a guard**: the system releases it the moment its holder dies, so a killed breaker blocks no one.
- **Without the socket** (not Linux; macOS answers `EINVAL`) the folder protocol runs alone. What remains is a run that is stopped between its second look at a guard and the move for as long as it takes others to take it: it displaces a live holder.
- **Whoever waits can be interrupted.** Only the atomic creation is acquired; the retry, the take-over and the timeout wrap it. The one wait inside an acquire serves the release, a finalizer that no timeout interrupts.

## The model

`BuildLock.cfg` checks the protocol with the socket mutex and the break in separate steps: one swap at a time and, in `BuildLockLive.cfg`, no lock that leaks for ever. `BuildLockNoGuard`, `BuildLockNoAdopt`, `BuildLockAgeLive`, `BuildLockStall`, `BuildLockBreakRace`, `BuildLockBreakGap` and `BuildLockFallbackLive` each break it by switching off the part they stand for. `BuildLockBreakGap.cfg` shows what remains without the socket, and `BuildLockNoSocket.cfg` checks the protocol with that pair of calls taken as one step, the accepted assumption of the fallback and of processes in other network namespaces that share a checkout. `npm run test:model-checks` runs them.
