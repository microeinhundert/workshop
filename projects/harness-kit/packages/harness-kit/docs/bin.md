# The bin and its bundle

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the kit ships as one bundled command line, `dist/cli.mjs`, so a hook starts fast: a warm hook call costs under 200 ms of CPU time. A call loads only the code answering it needs, a rebuild leaves a running hook the chunks it has yet to load, and an unsupported platform or Node version is refused before anything else loads.

## The bin runs from one bundled build

`npm run build` (`tooling/pack/build.ts`) runs `vp pack`, which bundles every entry of `tooling/pack/package-entries.ts` in one run, dependencies included, then adds compile hints to the chunks (see [A warm hook answers within 200 ms of CPU time](#a-warm-hook-answers-within-200-ms-of-cpu-time)), writes the SHA-256 of every source it bundled to `dist/sources.sha256`, writes `dist/reference.json`, what the docs site's reference pages are generated from: the command line's help, the configuration's JSON Schema, the protocol's JSON Schemas, the built-in Policies and the presets (which runs the source and is never bundled, so the hook path does not change), and lists every file it wrote in `dist/files.txt`, and turbo builds it before the package's tests.

Turbo restores a cached `dist/` into the folder that is there, without removing what it holds, which bypasses the swap below; so a `dist/` holding a file `dist/files.txt` does not list (a chunk of an older build) or lacking one it lists is not current (`kitBundleProblem`), and `ensureKitBuilt`, which the package's `pretest` step and the Vitest global setup run, rebuilds it, the swap replacing the folder whole (#1456).

Every step writes into a folder of its own beside `dist/` (`dist.next-<unique>/`), which replaces `dist/` only once all of them have passed (`tooling/pack/staged-build.ts`), so the hooks and the docs keep the previous build, whole, while a rebuild runs, and a failed build leaves it as it was.

The swap runs under the lock `dist.lock` (`build-lock.ts` of `@microeinhundert/bundle-freshness`, the package the freshness tooling is shared in) that `ensureKitBuilt` also takes, so `npm run build`, turbo and a test run never swap `dist/` at once; a build `ensureKitBuilt` started inherits its token (`BUNDLE_FRESHNESS_BUILD_LOCK_TOKEN`, trusted only while the lock names it), does not wait on its parent and takes the record over by writing its own process id into it, so that the lock stays held if the parent is killed.

The lock is created atomically (the record is written into `dist.lock.new-<unique>/`, which is renamed to `dist.lock`; a rename onto a folder with files in it fails), and removed, taken over or rewritten only under the guard `dist.lock.takeover`, so a take-over moves the lock it judged and no other.

The guard is created the same way (its owner record of host, process id and token is written into `dist.lock.takeover.new-<unique>/`, which is renamed to the guard) and only the run whose token it names lets go of it; a run breaks a guard only where its holder is gone (a record of this host naming a process that does not live; a record that cannot be read or is of another host by its age, ten seconds), never by age alone, so a holder that stalls keeps it.

A break reads the guard again, moves it aside (`dist.lock.takeover.gone-<unique>/`) and checks the token of what it moved, moving it back where it was another run's.

A try for the guard, a break included, runs under a socket mutex (`build-lock-socket.ts` of that package): an abstract unix-domain socket bound by a name made from the checkout's path, which the system releases the moment its holder dies, so no run takes the guard between a breaker's second look and its move, and a killed breaker blocks no one.

A mutex another process holds counts as a guard that is not free for now.

Where the system cannot bind such a name (not Linux; macOS answers `EINVAL`, which only a debug line `build_lock_socket_unsupported` notes, shown under `HARNESS_KIT_DEBUG=1`, while any other refused bind warns `build_lock_socket_unavailable` with its code) the folder protocol runs alone, and what remains is the pair of calls between that second look and the move: a run stopped between them for as long as it takes others to take the guard displaces a live holder (`BuildLockBreakGap.cfg` shows it; `BuildLockNoSocket.cfg` checks the protocol with that pair taken as one step, the accepted assumption of the fallback and of processes in other network namespaces that share a checkout).

A release that never gets the guard in twenty seconds logs the warning `build_lock_not_released` naming the lock and leaves it (named by the ending process, so it goes stale); a build that never gets the guard to take its parent's lock over fails at once with `PackFailed`, a build whose parent's token the lock does not name takes a lock of its own; and a build waiting for the guard is interrupted at once.

A build checks that the lock is still its own just before it swaps, whether `ensureKitBuilt` or `npm run build` started it.

The model `BuildLock.tla` of that package (`tooling/models/`) checks the protocol with `everystate` (`BuildLock.cfg`, with the socket mutex and the break in separate steps: one swap at a time and, in `BuildLockLive.cfg`, no lock that leaks for ever; the configurations `BuildLockNoGuard`, `BuildLockNoAdopt`, `BuildLockAgeLive`, `BuildLockStall`, `BuildLockBreakRace`, `BuildLockBreakGap` and `BuildLockFallbackLive` each break it by switching off the part of the protocol they stand for), run by `tests/shared/lib/build-lock.model.test.ts` of that package (`npm run test:models` there).

Run directly (`npm run test --prefix projects/harness-kit/packages/harness-kit`), the tests build nothing, so a bundled-bin test stops on a bundle that is not built or was built from sources whose content has changed since with `dist is not current, run build` and the first file that differs, rather than failing like a regression against the stale bundle (the test run's global setup). It compares contents, not times, so a branch switch and back, or a turbo cache hit that restores `dist/`, leaves the bundle current.

The bin and the subpath exports point at that output, and so do their types: the same run writes each export's declarations beside its bundle (`<name>.d.mts`, emitted from `tsconfig.declarations.json`, which compiles `src/` alone and reaches `@microeinhundert/kit-foundation` through its `paths`, since the declaration emit leaves out a file it resolves through `node_modules`), with the types of the bundled workspace packages inlined and Effect's imported from `effect` and `@effect/platform-node`, the published package's only dependencies, kept for their types. A module that imports the kit by its name therefore type-checks against the build, so turbo builds the kit before this package's `lint` and `typecheck` and before those of its docs contribution, `projects/harness-kit/apps/docs`.

The declarations come from `src/` alone because the emit writes the declaration of a program file outside the package beside that file, failing with TS6059 but writing it all the same: the package's own `tsconfig.json`, which includes the repository's `harness.config.ts`, would write `harness.config.d.ts` into the repository. A test runs the same emit, rooted at the root of the file system as the build's generator roots it, and fails when it declares a file outside the package and the sources of the workspace packages the build bundles, which belong to the program (`declarationsOutside` in `tooling/pack/declaration-emit.ts`).

`npm pack` packs `bin/` and `dist/` alone (the manifest's `files`), and `tests/app/cli.packed.test.ts` installs that tarball into a fresh project, type-checks a configuration that imports the package and its `/effect` entry, and runs `settings sync`, `config check` and a hook from it. The `harness-kit` command the manifest's `bin` links is `bin/harness-kit.mjs`, a committed stand-in that loads `dist/cli.mjs` with the same arguments: in this workspace `npm ci` links the executables before the root `prepare` script builds `dist/`, and npm links no bin whose file is missing, so the build itself could not be the link.

The stand-in only names the kit, its build and its exit code: the work is done by `bin/kit-launcher.mjs`, which it imports as `#bin/kit-launcher.mjs`. That file is a copy of `@microeinhundert/kit-foundation`'s launcher, shared by every kit, since a published kit installs without kit-foundation; the repository's `kit-launchers` Check fails on a copy that differs from it.

Where `dist/cli.mjs` is missing or cannot be loaded (a build stopped half-way left it cut off) and `src/` is there, as it is only in this repository, the launcher runs `src/app/bin.ts` instead, after a note on standard error (for whoever runs a command; from a hook that exits 0 it is in Claude Code's debug log, and the agent is not told): it registers a resolve hook that adds the export condition `microeinhundert-source`, under which the manifest maps every export to its `src/` module, so a configuration that imports the kit by its name loads the same modules as the bin. Node strips the types, which costs a few hundred milliseconds per run, so this is a fallback and not the hook path. Without `src/`, as in the published package, it names the build to run and exits 2.

On a Node older than the manifest's `engines.node`, the launcher runs no source, which that Node could not load, and names no build, which would not help: it says which version the kit needs, which it found and how to get the right one, on one line, and exits 2. A built bundle still answers for itself there ([The bin refuses an unsupported environment before it loads anything](#the-bin-refuses-an-unsupported-environment-before-it-loads-anything)).

The root's `settings:check` and `stop:check` run the kit from its source on purpose, with `MICROEINHUNDERT_SOURCE=true`, which has the launcher skip `dist/`: they run once per check, where startup is noise, and then need no build. Hooks still run `dist/cli.mjs` directly, which saves the stand-in's extra modules on every call.

| Entry             | Source                       | Published as                                                                                                                                                                                                                            |
| ----------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli`             | `src/app/bin.ts`             | bin `harness-kit`, which checks the platform and Node version, turns on Node's compile cache, registers its resolution and loading of the bundle's chunks and loads `src/app/cli.ts`                                                    |
| `harness-kit`     | `src/app/harness-kit.ts`     | `@microeinhundert/harness-kit`                                                                                                                                                                                                          |
| `effect`          | `src/app/effect.ts`          | `@microeinhundert/harness-kit/effect`, the pinned Effect                                                                                                                                                                                |
| `effect/<module>` | `src/app/effect-<module>.ts` | `@microeinhundert/harness-kit/effect/<module>` for `cli`, `process`, `testing` and `platform-node` (`@effect/platform-node`'s local-process modules, without the network modules that would bundle `undici`, `ws` and the Redis client) |
| `github`          | `src/app/github.ts`          | `@microeinhundert/harness-kit/github`, the GitHub forge and GitHub Issues tracker                                                                                                                                                       |
| `testing`         | `src/app/testing.ts`         | `@microeinhundert/harness-kit/testing`                                                                                                                                                                                                  |
| `jira`            | `src/app/jira.ts`            | `@microeinhundert/harness-kit/jira`, the Jira Cloud tracker                                                                                                                                                                             |

Because the entries are built together, Effect sits in chunks they share: a configuration or custom policy that imports `@microeinhundert/harness-kit/effect` or one of its subpaths, instead of `effect` itself, runs on the copy the bin has already loaded, never a second one. A policy that needs another Effect subpath gets it as one more `effect/<module>` entry. The entries re-export, which `house/no-re-export` forbids elsewhere; they are exempt in `vite.config.ts` as the entry of `@microeinhundert/effect-kit` is, and the `effect` entries are exempt from `oxc/no-barrel-file` too, since the bundle, not Node, resolves its modules.

`vp pack` runs only inside a package of the workspace: in any other folder it stops with "Package not found in workspace", and no option makes it bundle a scratch folder. To try a bundling option before it goes into `vite.config.ts`, call the bundler Vite+ wraps, tsdown, from a script in a scratch folder: `build` of `node_modules/vite/dist/tsdown/index.js` (the repository root's) takes the options of `vp pack`'s `pack` block, as in `await build({ config: false, entry: ['entry.ts'], outDir: 'out' })`.

## A rebuild leaves a running hook its chunks

A hook loads most of its chunks on demand (see [A hook call loads only what answering it needs](#a-hook-call-loads-only-what-answering-it-needs)), so a rebuild that swaps `dist/` while a hook runs on the previous build could take a chunk away before the hook loads it: the new build names every chunk whose code changed by another hash. The hook then failed closed with `ENOENT` on a chunk such as `dist/shell-writes-<hash>.mjs` (#1357).

So the swap keeps them: just before it, every chunk of the previous build that the new one lacks is hard-linked into `dist.retired/` beside `dist/` (`retireChunks`), with the moment it retired as its time of writing. Entries keep their names from build to build and never retire.

The bin loads them from there: its load hook (`retiredChunkLoading`, registered with its resolution of the chunks) lets Node load every module, and loads a chunk of the bundle that Node cannot load from `dist/` from `dist.retired/` instead, under its URL in `dist/`. Its imports then resolve as before, and a chunk the hook has loaded already is not loaded again. A chunk missing from both fails with Node's error for `dist/`, as without the hook; a hook that finds its chunks spends no measurable time in it (30 interleaved warm `PreToolUse` runs of a Bash call each, without against with it: 82.9 against 83.4 ms median CPU time, and 86.6 against 86.9 with the order turned round).

A retired chunk is removed at the first swap an hour after it retired (`RETIREMENT`), well past the ten minutes Claude Code gives a hook by default, so the chunks of a day of rebuilds do not pile up. `dist.retired/` lies outside `dist/`, so neither `npm pack` nor turbo's cache of the build nor the import-graph test sees it.

Two ways were weighed and left out. Loading every chunk at the start would undo the cuts of loading on demand, and versioned build folders behind a link named `dist` would break `npm pack` and turbo's cache, which keep the link and not what it points at, while a configuration that imports `@microeinhundert/harness-kit` would still reach the new build through it.

What remains is the entries: a configuration that imports `@microeinhundert/harness-kit` loads `dist/harness-kit.mjs` by its fixed name, the new build's once the swap has run, and that entry's chunks may be of the new build where their code changed. The configuration loads within the first milliseconds of a hook, so only a swap in that window reaches it.

A hook that still fails to load a part of the bundle (a swap inside the window above, or a turbo cache that restores `dist/` in place) says so and names the rebuild as a cause: the bin's report of a program that cannot load (`reportUnloadable`) and `withFailureReport`'s plain report of a failure report that cannot load both tell the reader that a rebuild running at the same moment can cause it and to run the command again in a moment (`tests/app/cli.unloadable-program.test.ts`, `tests/app/cli.unloadable-report.test.ts`).

A configuration that Node refuses for an export its module lacks names the cause too (`outdatedImportConfig` of kit-foundation): a chunk of the bundle (`./<name>-<hash>.mjs`) lacks one only while a build rewrites the bundle, so the notice says to retry in a moment, and the kit itself (`@microeinhundert/harness-kit`) lacks one when its build is older than the configuration, so the notice names the build to run (#2139, #2255).

A configuration whose load fails in the forms a swapped bundle leaves, a `TypeError` reading `bind` of `undefined` or Effect's `Fiber.runLoop: Not a valid effect` (an `Error` or the bare string it rejects with), says the same (`swappedBundle` and `swappedBundleConfig` of kit-foundation, proved at `configModule` level by `tests/features/config/api/config-module.test.ts` of kit-foundation); any other failure of a configuration is reported as its own problem, with no rebuild named.

`tests/app/cli.swapped-bundle.test.ts` holds a hook between its start and its first Policy, swaps in a build whose every chunk has a new name and checks that the hook still answers with its Policy's rule; `tests/tooling/pack/staged-build.test.ts` checks the retirement and its end.

## A warm hook answers within 200 ms of CPU time

Claude Code waits for a `PreToolUse` hook before every tool call. Loading Effect unbundled from `node_modules` alone takes about 500 ms, so the bin bundles and minifies it.

`tests/app/cli.startup.test.ts` runs the bundled bin as a hook configuration does, with a `harness.config.ts` (a stand-in, and the configuration of the repository the kit is built in with the modules it imports, on a call of its verifier), once to warm it, then 11 times; it prints the median and fastest CPU time (user and system together, which the process reports when it exits) and wall time on every run, passing or failing (`warm PreToolUse over 11 runs: CPU median … ms (fastest … ms), wall median … ms (fastest … ms)`).

It fails when the fastest CPU time exceeds the case's budget (170 ms for the stand-in, under the 200 ms limit, and 195 ms for the verifier, each grown by a load factor measured in the same run from a fixed reference process, `tests/fixtures/spawned/reference-work.mjs`, which loads Effect's core from its compile cache as most of a hook does, so a slower runner inflates it as it inflates the hook, which sorting and hashing rows did not (#1903); the scaling is `tests/helpers/startup-budget.ts`), which eight runs of the suite showed to be 140.8–147.3 ms for the stand-in at its fastest on an idle-enough machine.

The repository's configuration takes 155.3–168.5 ms at its fastest; the median, which a loaded stretch moved to 206.5 ms, is printed and held to nothing. Its budget also holds the configuration to the work of the kit: a configuration that imports `effect` or `@effect/platform-node` itself loads a second, unbundled Effect from `node_modules` beside the bundled one, which is why a configuration imports them from `@microeinhundert/harness-kit/effect` and its subpaths, and one that searches files as it loads pays for the search on every tool call. The repository's configuration did both for a while (it searched the kit's source for its public-surface markers, which its stop check now does when it runs) and took 307.4–357.4 ms (#2332).

It is a timing suite (`TIMING_SUITES`): `npm test` and `npm run test:coverage` run it in a Vitest project of its own, one file at a time, only once every other suite has ended.

A warm `PreToolUse` run spends most of its time loading and running Effect itself, which every hook needs: Node's own start takes about 25 ms of CPU, compiling (from the compile cache) and evaluating Effect's core, `Schema` and the kit's hook path most of the rest, and the call's own work, of which the shell parser's first parse of a Bash command is the largest share (about 6 ms; about half of it the type and structure parse every node's `Schema.TaggedClass` constructor runs, which Effect 4.2.0 offers no public way to skip: `disableChecks` skips only the filters).

### Measurements by change

Each change was measured against the build before it, interleaved, by median CPU time of warm runs and, from #766 on, by the instructions a warm run executes (`npm run measure:instructions`), which do not vary with the machine's load. A load is the one-minute load average of a 4-core machine.

| Change                                             | What it does                                                    | Result                                                                                               |
| -------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `--min-semi-space-size=16`                         | V8's young generation starts large enough for a warm hook       | about 6 garbage collections and 15 ms CPU less (median 183 → 168 ms)                                 |
| The command line loaded on demand                  | a hook call runs without `effect/cli` and the subcommands       | 10–20 ms CPU less, 5–10 %                                                                            |
| Built-ins' rules loaded on demand (#762)           | each rule in a chunk of its own                                 | hook path 924 239 bytes in 30 files → 871 014 in 25; `PreToolUse` median about 6 ms less             |
| The bin resolves its own chunks (#766)             | chunk imports skip Node's resolver                              | 2.5–3.2 % fewer instructions, about 11 ms CPU less                                                   |
| Compile hints (#766, hoisting #819)                | functions a hook runs are compiled with their chunk and cached  | about 16 % fewer instructions and 20 ms CPU less; hoisting a further 6.0–7.8 % and 8–11 ms           |
| Spawner and terminal on demand (#766)              | a call that spawns nothing loads no `node:child_process`        | 1.2–1.7 % fewer instructions, 4–6 ms CPU less                                                        |
| The shell parser off the hook path (#766)          | only a module that reads a Bash command loads it                | hook path 879 587 → 848 674 bytes; a prompt about 1.5 % fewer instructions                           |
| The file guards' ask mode (#820, measured in #865) | the 1.x guards ask about what they cannot resolve (gone in 2.0) | a Bash `git status` 2.3 % more instructions, the verifier's call 0.7 %, other calls within the noise |

Together the three changes of #766 run 20–22 % fewer instructions. The medians of the startup test then fell from 172–190 ms to 139–164 ms (stand-in) and 144–156 ms (this repository's configuration) at a load of 1.5–2.3, and after #819 to 131.5–136.1 ms and 136.2–140.8 ms at a load of 3.0–3.3.

| Measured and left out                                                                        | Why                                                                |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Wrapping object methods for compile hints                                                    | 0.4–0.5 % more instructions                                        |
| A cheaper namespace helper                                                                   | 0–0.8 % fewer instructions, within the spread                      |
| Deferring the `/effect` barrel (7.7 % more instructions for a configuration that imports it) | it would change when Effect's modules run                          |
| Building schemas lazily in the hook path                                                     | it would change the values the library exports; at most about 4 ms |
| Escaping non-ASCII characters of the chunks                                                  | no gain                                                            |
| A larger young generation                                                                    | a warm hook already collects no garbage                            |
| One shared parse of a command, a memo in `parse`                                             | no gain beyond the spread                                          |
| Loading the protocol adapters on demand                                                      | no gain                                                            |

<details>
<summary>The measurements in full</summary>

CPU time, unlike wall time, hardly grows when other work loads the machine: on a 4-core machine at a one-minute load of 9–13 (the load average over the last minute, as `uptime` gives it first; every load this page quotes is that one) the median is about 160–170 ms while the wall time ranges from 190 to 450 ms, and a 60 ms regression (a busy loop at load) took the median to 230 ms and failed the test. That line in the CI log is the current figure.

Since the three changes below (#766), the medians are 139–164 ms for the stand-in and 144–156 ms for the repository's configuration on a 4-core machine at a one-minute load of 1.5–2.3 (eight runs of the suite), a margin of at least 36 ms, against 172–190 ms before them; at a one-minute load of 0.7, 40 interleaved warm runs of each build took 191 ms (stand-in) and 200 ms (verifier) before and 152 ms and 161 ms after.

CPU time still grows with a heavier load, if far less than wall time: at a one-minute load of about 3 (six runs of the suite) the medians were 149–157 ms for the stand-in in four runs and 183 and 195 ms in two, and 154–175 ms for the repository's configuration.

Since hoisting the declarations a hook runs (#819, below), the medians at a one-minute load of 3.0–3.3 are 131.5–136.1 ms for the stand-in and 136.2–140.8 ms for the repository's configuration (three runs of the suite, each warm run after Node's compile cache in `node_modules/.cache/harness-kit/compile-cache` was filled), and 40 interleaved warm runs of each build at a one-minute load of 3.0–3.4 took 150.3 ms (stand-in) and 154.5 ms (verifier) before and 138.9 ms and 144.0 ms after.

With two busy loops added to a one-minute load of 3.3–3.5 the suite's medians still reached 144–175 ms and 159–184 ms (four runs, before the compile cache moved beside the bundle, later into `node_modules/.cache/`).

What the file guards' ask mode of 1.x (#820, removed with the guards in 2.0) cost a Bash call was measured by instructions (#865, five runs each, the build before it, `eb1b85c2`, against the build with it and the papercuts of #862–#868): a `PreToolUse` of the main agent's `git status` runs 2.3 % more (485.5 against 496.9 million), the verifier's filtered test run (`npm run test -- --filter=<a package>`) under the repository's configuration 0.7 % more (538.4 against 542.1 million), and a `UserPromptSubmit` and an `Edit` `PostToolUse` within the noise (+0.4 %, 0.0 %): most of a Bash call's own work is the first parse and walk of its command, whose functions compile on that call, not the ask mode's reading of it.

`npm run measure:instructions` measures the verifier's call too (`PreToolUse Bash verifier`). Two cuts were measured against the build before them and showed no gain beyond the run-to-run spread: one parse of a command shared by every Policy that reads it (a memo in `parse`, left out) and reading what each script evaluates once for both questions the guards ask of it, with the line's assignments read only when a write's target or evaluated text needs them (`scriptEvaluation`, kept until the guards went in 2.0).

The verifier's warm median then ranged from 157.6 to 193.3 ms, and the stand-in's from 156.1 to 190.5 ms, over ten runs of the suite at one-minute loads of 1.7–3.0 on a 4-core machine other agents were loading, against 152.8 ms (verifier) and 144.5 ms (stand-in) in the coverage run at a load of 2.3 before: the spread is the machine's, which the instruction counts above do not see.

The target of #865, a verifier median of 160 ms or less, is met on the build of that issue's branch (the ask mode, the papercuts of #862–#868, the hoisting of #819): five runs of the startup suite's verifier test gave 133.4, 136.3, 148.5, 149.8 and 152.6 ms of CPU time, at one-minute loads of 9–16 on a 4-core machine other agents were loading (well above the load of 3 the target names, so the figures are an upper bound; the stand-in's medians in the same runs were 117.8, 146.9 and 161.8 ms).

No further cut was made after #865: lazy loading of the shell parser's chunk would not help, since the verifier's every Bash call parses its command, and the earlier readings of 156–190 ms were taken at loads the machine no longer had.

The hook command passes `--min-semi-space-size=16` (`HOOK_NODE_OPTIONS`): V8's young generation then starts large enough for what a warm hook allocates while it loads, which saves about six garbage collections and some 15 ms of CPU time per hook (median 183 ms without against 168 ms with, in the startup test). A V8 option set from inside the process comes too late for the heap, so it is a Node option of the command; `settings check` reads an entry written without it as one that differs, and `settings sync` rewrites it.

Three changes cut what loading costs (#766), each measured interleaved against the build before it, by the instructions a warm run executes (`npm run measure:instructions`, five runs each) and by median CPU time; together they run 20–22 % fewer instructions (a `UserPromptSubmit` 598.5 against 475.0 million, a Bash `PreToolUse` 667.9 against 521.5 million, an `Edit` `PostToolUse` 605.8 against 483.8 million):

- **The bin resolves its own chunks.** Before it loads its program, `src/app/bin.ts` registers a resolution hook (`module.registerHooks`): a chunk's relative import of another chunk in the bundle's real folder resolves straight to that chunk's URL, as an ES module, without Node's resolver, which looked up the real path and the format of each of the hundred-odd imports a hook call makes. Every other specifier still goes to Node, and so does a chunk imported from a path that is not the bundle's real one, so no module loads under two URLs (which would load a second copy of Effect). 2.5–3.2 % fewer instructions, about 11 ms less CPU time.
- **The bundle carries compile hints.** Node's compile cache keeps the code V8 compiled while it compiled a chunk, which holds only the functions V8 compiles eagerly; every other function a hook called was compiled again on every call, about 1 900 on a warm `PreToolUse`.
  - `npm run build` (`tooling/pack/build.ts`) runs `tooling/compile-hints/apply-compile-hints.ts` after `vp pack`: it runs the fresh bundle on four hook calls (`PROFILED_CALLS`: a prompt, a Bash call of the main agent and one of the verifier, an edit) with Node recording which functions ran (`NODE_V8_COVERAGE`), and wraps each of them that is a function expression or an arrow function in parentheses, which V8 takes as the sign to compile it with its chunk, so the cache keeps it.
  - Parentheses would turn a function declaration into an expression, so a declaration of a chunk's top level that ran is hoisted instead (#819): it moves before the chunk's first statement as the same function in parentheses, assigned to a `var` of its name (`var f=(function f(e){…});`), with a semicolon left where it was so the statements around it stay apart, so it is defined before any of the chunk's code runs, as the declaration was.
  - Only another chunk could call it earlier, which a chunk of a static import cycle allows (the shell parser's two chunks import each other), and a name the chunk assigns to could stop naming the same function; in a chunk of a cycle (`chunksInImportCycles`) and for a name assigned anywhere in the chunk, the declaration stays where it is.
  - Hoisting about 265 declarations of a warm `PreToolUse` runs 6.0–7.8 % fewer instructions (a `UserPromptSubmit` 472.8 against 436.1 million, a Bash `PreToolUse` 521.2 against 490.1 million, an `Edit` `PostToolUse` 480.4 against 447.2 million) and takes 8–11 ms of CPU time off the medians at a one-minute load of about 3; it adds about 2.6 KB to the hook path (835 646 bytes in 24 files).
  - A method, a class constructor, an accessor or a declaration inside a function cannot be wrapped or moved without changing what it means, so about 190 of them still compile on each call; a function only other calls run stays lazy, as before, and a new hot path is hinted by adding its call to `PROFILED_CALLS`.
  - Hinting every function instead costs more than it saves (V8 then deserializes code nothing runs), and so does hinting only the larger ones.
  - The parentheses add about 3 KB to the hook path.
  - About 16 % fewer instructions, about 20 ms less CPU time.
- **Node's process spawner and terminal load on demand.** The bin provides its own platform (`BIN_PLATFORM`): `@effect/platform-node`'s file system, paths and standard I/O, its process spawner loaded and built on the first spawn, and no terminal, which only the command line asks for and provides itself; a hook call that spawns nothing no longer loads `node:child_process`, `node:net`, `node:util` or `node:readline`, and the hook path holds one file less. The import-graph test fails when it imports `node:child_process` or `node:readline` again. 1.2–1.7 % fewer instructions, 4–6 ms less CPU time.

Four more candidates were measured (#819, by instructions, five runs each) and left out:

- **Wrapping object methods** as properties holding a function in parentheses (`m(){…}` as `m:(function(){…})`, the 44 without `super` a warm hook runs): 0.4–0.5 % more instructions, no gain.
- **A cheaper namespace helper.** The bundle builds each module namespace an entry re-exports (`export * as Schema …`) with Rolldown's helper, a getter per export: about 160 namespaces with 4 100 getters on a warm hook, about 4 ms. Reading the keys with `Object.keys` or reusing one property descriptor ran 0–0.8 % fewer instructions, no gain; most of these namespaces only the `/effect` entries use, but Rolldown builds each in the chunk of its module, which the hook path loads anyway.
- **The `/effect` barrel.** A configuration that imports `@microeinhundert/harness-kit/effect` runs 7.7 % more instructions (611.8 against 567.9 million on the verifier's call) and takes about 8–10 ms more CPU time than one that does not, since an ES module must evaluate every module it re-exports, about 50 of Effect's that only the barrel holds, before the configuration runs. Deferring them would change when Effect's modules run, so the cost stays; a configuration that needs none of Effect pays nothing. Per-module subpath exports (`<kit>/effect/<Module>`) were weighed against that cost (#826) and not added (ADR 0016).
- **Building schemas lazily in the hook path's chunks.** Evaluating `touches`, `hook-answer`, `tracker` and `tracker-operations` takes about 14 ms of a warm stand-in hook (median of 15 runs, each chunk's evaluation timed). Most of it builds what every call uses (the configuration, Policy, Decision and hook schemas); the rest, the protocol schemas of the external forge and tracker, `@microeinhundert/harness-kit` exports, and every TypeScript configuration imports it, so building them on first use would change the values the library exports. The built-ins' option schemas are at most about 4 ms (#766, below). Loading `node:crypto`, which `@effect/platform-node`'s file system imports, costs about 0.6 ms.

Escaping the few non-ASCII characters of the chunks, so that V8 reads them as one-byte text, measured no gain and was left out; a larger young generation than `--min-semi-space-size=16` cannot help, since a warm hook already collects no garbage under it (`--trace-gc`).

</details>

## A hook call loads only what answering it needs

The bin answers a hook call in the forms a hook configuration writes (`hook <event>`, with `--config <path>` or `--config=<path>` after the event or before the subcommand, `hookCall`) without the command line: `harnessKitProgram` runs `answerConfiguredHook` itself, and loads `effect/cli` and every subcommand through a dynamic `import(…)` only for any other arguments, which the `hook` subcommand answers the same way.

`vp pack` writes what a dynamic import loads into chunks of its own, so this cut about 10–20 ms of CPU, some 5–10 %, from a warm `PreToolUse` run (measured interleaved against the build before it, 40 warm runs each, by median CPU time).

`tests/app/cli.import-graph.test.ts` keeps the hook path small: it fails when the files the bin loads for a hook call hold the command line, `effect/cli`'s parser (its `CliError` alone is allowed: the failures mark their user message with it), `effect/http` the GitHub and Jira adapters, the shell parser or the package-manager detection. No test caps its size in bytes or files; measure a change that grows it (`npm run measure:instructions`, the startup test). `tests/app/cli.test.ts` checks that both paths answer alike.

Keep it that way when the kit grows:

- **A new subcommand** goes into `harnessKitCommand` only, with its feature code imported from its own `src/app/cli/<name>-command.ts`; nothing the hook path imports may import a subcommand, `harness-kit-command.ts` or `command-line.ts`.
- **A new built-in Policy** (an entry of `BUILT_IN_CONSTRUCTORS`) is two modules, built with `builtInConstructor`, which `BUILT_IN_CONSTRUCTORS` requires (`BuiltInConstructor`):
  - its **descriptor**, `<name>-constructor.ts`, which every hook call loads with the configuration: the name, the options Schema, fail mode, timeouts, loosenings and `matchers` (the events, tools and agent types it runs for).
    - Every top-level option of the options Schema carries a `description` annotation on its value Schema (before `Schema.withDecodingDefaultKey` or any other transformation, which drop an annotation put after them: the "JSON Schema" section of the Effect playbook's schema reference says where an annotation survives) and its default as `withDecodingDefaultKey`; the reference renders both (`optionsReference`, whose test fails for an option without a description, and its descriptions suite for a description the JSON Schema drops), and the docs site's option tables come from them. A field of a list option's entries carries both the same way, and has a row below its option; no description says a default in words.
    - A custom check JSON Schema cannot express gives its filter `toJsonSchema: unexpressedCheck`, or the check drops the description of the Schema it ends.
    - Keep it to definitions (schemas, constants, pure functions), with no work at load (no decoding, no file or process access, no JSON Schema built), and import only light model modules: never the rule, an adapter (`/github`, `/jira`, HTTP), the tracker, settings, `explain` or the testing helpers, nor a module that imports `@microeinhundert/harness-kit-shell-syntax`.
    - A value both halves need (the options Schema, a constant of the matchers) lives in a model module or the descriptor, never in the rule (`EDITING_TOOLS`).
  - its **rule**, `<name>-rule.ts` in its slice, named so: `rules: () => import('#src/features/<slice>/lib/<name>-rule.ts')` gives it to `loadChunk`, and `decide` builds the `run` from that module, the options and the entry (`afterVerdict` likewise, for a Policy whose work follows the Verdict; without `decide` it allows every call without loading anything).
    - It loads the first time a call its matchers name reaches it, so a configuration without the constructor, or a call of an event it does not answer, never loads it.
    - A Policy with nothing to do on most calls its matchers name gives the descriptor a gate, `admits` (`RuleGate`: a few file reads, no failure), which runs before the load and allows a call it turns away without loading the rule (`worktreeCheckPending`, `docs/session-start.md`).
    - Nothing else on the hook path may import the rule statically; a rule may import its descriptor and anything the hook path loads.
    - A rule chunk that cannot load (a broken install) is a defect of the Policy's `run`, which its fail mode answers like any other: `closed` denies the call, naming the load failure, and `open` allows it and logs `policy_failed_open`.

  `vp pack` writes each rule into a chunk of its own and folds the modules it shares with the hook path back into the chunks the hook path already loads, as long as no module of the bundle uses a top-level `await` (the bin imports its program with `void import(…)` for that reason): with one, a model module the descriptor and the rule share becomes a chunk of its own that every hook call loads, and its import and export lists cost more than the code moved.

  `tests/app/cli.import-graph.test.ts` checks both: every built-in's `<name>-rule-<hash>.mjs` chunk is loaded by a dynamic import of the hook path and by nothing static, so a hook call whose configuration uses no built-in loads none of them.

  Loading every built-in's rule so (#762) cut the hook path from 924 239 bytes in 30 files to 871 014 in 25, and a warm `PreToolUse`'s median CPU time by about 6 ms (60 interleaved warm runs each; a `UserPromptSubmit`'s median unchanged, its fastest 10 ms lower): most of a warm hook's CPU time is Effect's own modules evaluating, not the kit's code.

  Which module a rule imports decides how many files the hook path holds. A chunk loaded on demand that imports a module the hook path also loads, by another module than the one the hook path imports it through, makes `vp pack` split that module, and what it needs, into a chunk of its own, which every hook call then loads as one more file: a rule that imported `shell-writes.ts` directly, where the hook path loaded it through `tool-call-writes.ts`, split it off into three extra files (#666).

  Import a module the hook path shares through the same module the hook path imports it by. The suite's file-count failure names every file of the hook path, so the split-off chunk shows by the name of its module (`shell-writes-<hash>.mjs`).

- **Code only a command, an adapter or a failure report needs** loads through `loadChunk`, as the command line, the kit's GitHub and Jira adapters with the HTTP client they run on (loaded by `adapter-layers.ts` only when the configuration names one) and `reportUserFailure` (which prints a refusal as the command line does, with the kit's `cliFormatter`) do. Code already loaded on demand imports what it needs directly: a second `loadChunk` inside a rule or a command adds a chunk and saves nothing (the package-manager detection, which only rules and the `settings` commands ask for, is imported so). The core library (`@microeinhundert/harness-kit`) is on every hook's path too, since a TypeScript configuration imports it: what it exports statically loads with it.
- **The shell parser** (`@microeinhundert/harness-kit-shell-syntax`) loads only with a module that reads a Bash command, never with the hook path: `callWrites` loads `shell-writes.ts` for a Bash call whose files a Policy asks for (`new-file`, or a Policy with a `stack`), `touchPolicy` loads `commit-places.ts` for a finished Bash call, and `readCommandLine` loads `line-reader.ts` for a Bash call a configuration's own Policy asks about, each through `loadChunk`, and the rules that parse a command load it with their chunk.
  - A module the hook path imports may import the parser only so; the import-graph test fails when the hook path holds it.
  - `vite.config.ts` puts the parser and the kit's modules that only read a command with it into one chunk, `shell-syntax-<hash>.mjs`, which the suite checks: left to the automatic chunking, the modules the rules share split into a chunk each, three files more on every Bash call.
  - A new module of that kind joins the group (`SHELL_SYNTAX_CHUNK`) when a Bash call would otherwise load it as a file of its own.
  - The parser's option grammar (`argument-reading.ts`, exported as `argumentGrammar`, `readArguments` and `optionsNamed`) is the exception: the kit's modules off the parser's chunk read the options of their programs with it, so it has a chunk of its own, `option-grammar-<hash>.mjs` (`OPTION_GRAMMAR_CHUNK`), which imports neither chunk, and the shell parser's package declares `"sideEffects": false`, so a module that imports only the grammar from the parser's entry does not pull the parser's chunk in with it.
  - The load-time check of the boundary lets such a module call the grammar's exports while it loads (`OFF_CHUNK_EXPORTS`).

  The group's chunk and the chunk of the kit's modules that use it import each other, so whichever loads first runs before the other has defined what it exports: a module may use what it imports across the group's boundary only inside a function, never while it loads.

  A top-level `Schema.is(Partial)` over a class of the parser (or any other call, `extends` or field of a class that reads such an import) reads `undefined` there and breaks the bundled bin with "Cannot read properties of undefined (reading 'ast')", which the build's compile-hints step met first (#868). `tests/tooling/pack/shell-syntax-boundary.test.ts` reads every module of `src/` before any build and fails on such a use, naming the module and the import (`loadTimeBoundaryUses`); test a parse result's kind with `Predicate.isTagged(result, 'Partial')` inside the function that reads it.

  Taking the parser off the hook path (#766) cut the hook path from 879 587 bytes to 848 674 in 25 files. Measured interleaved against the build before it by the instructions a warm run executes (`valgrind --tool=callgrind`, which, unlike CPU time, does not vary with the machine's load; three runs each), a `UserPromptSubmit` runs about 1.5 % fewer (about 650 against 657 million) and a Bash `PreToolUse`, which then loaded the parser with `self-protection` (a 1.x Policy), as many as before (716 against 717 million).

  By median CPU time (50 interleaved warm runs each, on a 4-core machine at a one-minute load of 18–24) a `UserPromptSubmit` takes 6.8 ms less, a `PreToolUse` of `Read` 2.7 ms less and a Bash `PreToolUse` 1.2 ms less, within the spread. Two more candidates measured no gain and were left out: loading the protocol adapters on demand, and, as an upper bound for building the built-ins' option schemas lazily, a build without every descriptor but the two on by default saved only about 4 ms of a `PreToolUse`'s median.

- **Measure a change to the hook path** by the instructions a warm hook run executes: `npm run measure:instructions -- [before] [after] [--runs N]` compares two builds, each a revision or a built `dist` folder: `before` is `HEAD` and `after` the working tree unless given, and `--runs N` (or `--runs=N`) gives the runs, so a word of digits only, such as a short sha, names a revision.
  - It builds a revision with `npm run build` in a detached worktree that uses the repository's `node_modules` (so the workspace packages it depends on are the working tree's), builds the working tree in place, and runs a `dist` folder as it is (a folder that exists, holding `cli.mjs`, named relative to `projects/harness-kit/packages/harness-kit`, where npm runs the script), linked into a package folder with the working tree's `package.json`; so a `dist/` patched by hand to try a change needs no commit and no build, against a revision (`npm run measure:instructions -- HEAD ../dist-patched`) or another copy (`npm run measure:instructions -- ../dist-before ../dist-patched --runs 3`), and its compile cache fills in the package folder's `node_modules/.cache/harness-kit/` it is linked into.
  - It runs each bin on a `UserPromptSubmit`, a Bash `PreToolUse` and an `Edit` `PostToolUse` with the repository's `harness.config.ts` and the modules it imports, warm, under `valgrind --tool=callgrind`, interleaved (5 runs each unless given), and prints the median counts and the change per payload with every run's count.
  - Each run runs every payload under callgrind for both builds, so the time grows with the runs and with the machine's load: at the default 5 runs it took about 5 minutes on a 4-core machine at a one-minute load of about 3 and about 13 minutes on a shared machine under the heavier load of #766 (one-minute loads of 10–24), and 2 runs about 2½ minutes on the 4-core machine, builds included (two built `dist` folders need none: 1 run took about 1 minute); for a quick look give fewer runs (`npm run measure:instructions -- HEAD --runs 2`) and read only a large change from it.
  - The count does not grow with the machine's load, where CPU time on a shared, loaded machine cannot resolve differences below about 5 ms (#766 measured at one-minute loads of 10–24); a single run's count still varies by up to about 3 % (four warm `UserPromptSubmit` runs of one build: 582.7 to 598.2 million; V8's `--single-threaded` does not steady it), and two builds of the same hook path differed by up to 1.7 % in the medians of three runs, so read a change below about 2 % as none and raise the runs to see a smaller one.
  - Timing many warm runs of each build, interleaved, by fastest and median CPU time, stays the check of what a change costs in milliseconds; a single wall-clock run varies by more than the change.

## The bin refuses an unsupported environment before it loads anything

harness-kit runs on macOS and Linux with Node.js 26 or newer, under npm, pnpm and bun. The bin checks the platform and Node version first (`environmentRefusal`): the bundle's entry holds that check and imports nothing statically, so even an old Node parses it and runs the check instead of failing to load the bundle with no reason given; it reaches `node:module` for the compile cache through `process.getBuiltinModule` only once the check has passed.

Elsewhere it answers with what the kit needs and what it found (`harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found win32 with Node.js 26.13.1.`) and loads nothing more: a `SessionStart` shows it as a notice on standard output, and every other hook call exits 1 with it on standard error, which Claude Code reports as a broken hook and goes on past, so it blocks no call and no stop (the native permission rules and the sandbox still apply); every command, `config check` and `settings sync|check` included, fails with it (exit 2) before doing any work.

Where only Node is too old, the line goes on with what to do: quit the app that ran the command and open it again, or start the app or the command from a shell whose `node -v` says 26 or newer. A session keeps the environment the app opened it with, so nothing run in it can put its Node right: after a restart of the Mac, the Claude desktop app's read of the shell's environment timed out, and the sessions it resumed ran the oldest Node nvm had installed until the app was opened again (#2832).

A project whose package manager the kit does not run under (yarn) or cannot name fails `config check` and `settings sync|check` with `PackageManagerUnsupported` or `PackageManagerConflict` before they print or write anything ([The kit names the project's package manager](package-manager.md#the-kit-names-the-projects-package-manager)). The package manifest states the same support in `engines.node` and `os`, so an install warns too, which a change to `MINIMUM_NODE_MAJOR` or the platforms of `SUPPORTED_ENVIRONMENT` updates with it. `tests/app/cli.environment.test.ts` runs the bundled bin in a Node that reports another platform or version (`runBundledBinOn`).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                           | Where                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------- |
| The command line and its entry | `src/app/cli/`, `src/app/bin.ts`                                                  |
| The bundle and its tooling     | `vite.config.ts`, `tooling/pack/`, `tooling/compile-hints/`, `tooling/reference/` |
| The startup and bundle tests   | `tests/app/`                                                                      |

### Files named on this page

| Symbol                                                        | File                                                                  |
| ------------------------------------------------------------- | --------------------------------------------------------------------- |
| `vp pack`                                                     | `vite.config.ts`                                                      |
| —                                                             | `tooling/compile-hints/`                                              |
| `dist/sources.sha256`                                         | `tooling/pack/bundle-config.ts` (the shared `recorded-sources.ts`)    |
| `dist/files.txt`                                              | `tooling/pack/build-files.ts`                                         |
| `npm run build`, `buildKitInStaging`                          | `tooling/pack/build.ts`, `tooling/pack/staged-build.ts`               |
| —                                                             | `tooling/reference/`                                                  |
| its tests                                                     | `tests/tooling/reference/reference-model.test.ts`                     |
| `kitBundleProblem`                                            | `tooling/pack/bundle-problem.ts`                                      |
| its tests                                                     | `tests/tooling/pack/bundle-problem.test.ts`                           |
| its tests                                                     | `tests/app/bin.linked-command.test.ts`                                |
| its tests                                                     | `tests/app/effect.test.ts`                                            |
| `HOOK_NODE_OPTIONS`                                           | `src/features/settings/model/hook-settings.ts`                        |
| `module.registerHooks`, `retiredChunkLoading`                 | `src/app/bundle-resolution.ts`                                        |
| `retireChunks`, `RETIREMENT`                                  | `tooling/pack/staged-build.ts`                                        |
| its tests                                                     | `tests/app/cli.swapped-bundle.test.ts`                                |
| its tests                                                     | `tests/tooling/pack/staged-build.test.ts`                             |
| —                                                             | `tooling/compile-hints/hoisted-declarations.ts`                       |
| `chunksInImportCycles`                                        | `tooling/compile-hints/import-cycles.ts`                              |
| `BIN_PLATFORM`                                                | `src/app/cli/bin-platform.ts`                                         |
| `hook <event>`                                                | `src/app/cli/hook-call.ts`                                            |
| `harnessKitProgram`                                           | `src/app/cli/harness-kit-program.ts`                                  |
| `effect/cli`                                                  | `src/app/cli/command-line.ts`                                         |
| `harnessKitCommand`                                           | `src/app/cli/harness-kit-command.ts`                                  |
| `builtInConstructor`                                          | `src/features/config/lib/built-in-constructor.ts`                     |
| `EDITING_TOOLS`, `TEXT_EDITING_TOOLS`                         | `src/features/protection/model/editing-tools.ts`                      |
| its tests                                                     | `tests/features/config/lib/built-in-constructor.load-failure.test.ts` |
| `loadChunk`                                                   | `src/shared/lib/bundle-chunk.ts`                                      |
| —                                                             | `src/features/config/lib/built-in-adapters.ts`                        |
| `reportUserFailure`                                           | `src/shared/lib/user-message-report.ts`                               |
| `cliFormatter`                                                | `src/shared/lib/cli-formatter.ts`                                     |
| `callWrites`                                                  | `src/features/protection/lib/tool-call-writes.ts`                     |
| —                                                             | `src/shared/model/command-words.ts`                                   |
| —                                                             | `src/shared/model/git-invocation.ts`                                  |
| —                                                             | `src/shared/model/package-launchers.ts`                               |
| —                                                             | `src/features/protection/model/shell-writes.ts`                       |
| `SHELL_SYNTAX_CHUNK`                                          | `tooling/pack/shell-syntax-chunk.ts`                                  |
| `loadTimeBoundaryUses`                                        | `tooling/pack/shell-syntax-boundary.ts`                               |
| —                                                             | `src/features/forge/api/external-forge.ts`                            |
| —                                                             | `src/features/tracker/api/external-tracker.ts`                        |
| `npm run measure:instructions -- [before] [after] [--runs N]` | `tooling/instruction-count/`                                          |
| `environmentRefusal`                                          | `src/app/supported-environment.ts`                                    |
| its tests                                                     | `tests/app/cli.import-graph.test.ts`                                  |
| its tests                                                     | `tests/helpers/bundled-bin.ts`                                        |
| its tests                                                     | `tests/helpers/bundled-bin-cpu.ts`                                    |
| `optionsReference`                                            | `tooling/reference/reference-model.ts`                                |
| `unexpressedCheck`                                            | `src/shared/model/json-schema-check.ts`                               |
