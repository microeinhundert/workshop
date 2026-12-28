# The build lock and the staged build

Read this before changing `build-lock*.ts`, `staged-build.ts` or the model `tooling/models/BuildLock.tla`, which changes with them ([Tools of an agent](../../../docs/agents/tools.md#everystate)).

## Who takes the lock

The build lock `dist.lock` is the one every kit's `pretest` step and global setup take around the build they start, and so does every kit's build, whose `tooling/pack/build.ts` runs under `underBuildLock` (`buildBundle`, or `buildInStaging` with steps of its own before the swap). So a direct `npm run build`, turbo and a test run never swap `dist/` at once.

A build that a step started inherits its token (`BUNDLE_FRESHNESS_BUILD_LOCK_TOKEN`, trusted only while the lock names it), does not wait on its parent and takes the record over by writing its own process id into it, so that the lock stays held if the parent is killed. A build whose parent's token the lock does not name takes a lock of its own.

## The staged build

`buildInStaging` (`src/shared/lib/staged-build.ts`) builds into a folder beside `dist/`, checks that the build lock is still its own (`HeldLockCheck`) and only then swaps the bundle in, the swap alone uninterruptible.

## The lock and its guard

- **The lock** is created atomically: the owner record is written into `dist.lock.new-<unique>/`, which is renamed to `dist.lock`, and a rename onto a folder with files in it fails. It is removed, taken over or rewritten only under the guard `dist.lock.takeover`, so a take-over moves the lock it judged and no other.
- **The guard** (`build-lock-guard.ts`) is created the same way (its record holds host, process id and token), and only the run whose token it names lets go of it. A run breaks a guard only where its holder is gone (a record of this host naming a process that does not live; a record that cannot be read or is of another host by its age, ten seconds), never by age alone, so a holder that stalls keeps it. A break reads the guard again, moves it aside (`dist.lock.takeover.gone-<unique>/`) and checks the token of what it moved, moving it back where it was another run's.
- **The socket mutex** (`underSocketMutex`, `build-lock-socket.ts`): a try for the guard, a break included, runs under an abstract unix-domain socket bound by a name made from the checkout's path, which the system releases the moment its holder dies, so no run takes the guard between a breaker's second look and its move, and a killed breaker blocks no one. A mutex another process holds counts as a guard that is not free for now.
- **Without the socket**, where the system cannot bind such a name (not Linux; macOS answers `EINVAL`, which only the debug line `build_lock_socket_unsupported` notes, while any other refused bind warns `build_lock_socket_unavailable` with its code), the folder protocol runs alone. What remains is the pair of calls between the second look and the move: a run stopped between them for as long as it takes others to take the guard displaces a live holder.

## Waiting and letting go

- `buildLock` (`src/shared/lib/build-lock.ts`) acquires only the atomic creation of the lock, and the retry, the stale take-over and the timeout wrap the scoped resource, so a run that waits is interrupted at once. So is a build that waits to adopt its parent's lock: `guardedPolling` repeats the single try of the guard outside its bracket. The in-acquire loop of `guardedAwait` serves only the release, a finalizer that no timeout interrupts.
- A release that never gets the guard in twenty seconds logs the warning `build_lock_not_released` naming the lock and leaves it (named by the ending process, so it goes stale). A build that never gets the guard to take its parent's lock over fails at once with `PackFailed`.

## The model

`BuildLock.cfg` checks the protocol with the socket mutex and the break in separate steps: one swap at a time and, in `BuildLockLive.cfg`, no lock that leaks for ever. The configurations `BuildLockNoGuard`, `BuildLockNoAdopt`, `BuildLockAgeLive`, `BuildLockStall`, `BuildLockBreakRace`, `BuildLockBreakGap` and `BuildLockFallbackLive` each break it by switching off the part of the protocol they stand for. `BuildLockBreakGap.cfg` shows what remains without the socket, and `BuildLockNoSocket.cfg` checks the protocol with that pair of calls taken as one step, the accepted assumption of the fallback and of processes in other network namespaces that share a checkout. `tests/shared/lib/build-lock.model.test.ts` runs them (`npm run test:models`).
