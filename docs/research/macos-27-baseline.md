# The owner's Mac on macOS 27: a fresh baseline

Read on 2026-12-29 for issue #3438. The owner's Mac was factory-reset and moved from macOS 15.7.2 (24G325) to macOS 27.3.1 (26C91), so every reading the repository took on it before is a reading of another system. This note lists each claim of the repository that rests on such a reading, says how it was read then and what it reads now, and marks what still holds.

**How to read it.** Each row carries one state:

- **Verified**: read again on macOS 27 by the same method, and it holds (a number within its stated range or bound).
- **Changed**: read again, and it no longer holds; the document, rule or constant it stands in is corrected in the same pull request, and a dated record keeps its old number beside the new one.
- **Inferred**: not read again, but follows from a reading that was (said which).
- **Not testable here**: not read again, with the reason. A run that draws on the GPU waits for the owner's word while #2831 is open (`projects/perihelion/AGENTS.md`, "The GPU"); a step that takes `sudo`, an account, a second Mac or a person is the owner's.

Every reading below was taken in this session unless it says otherwise. Other sessions shared the Mac (#3437 among them), so each timing has the one-minute load average `uptime` showed just before it.

## The system at the time

| What           | Then (macOS 15)                                  | Now                                                                                                                       |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| macOS          | 15.7.2 (24G325)                                  | 27.3.1 (26C91), Darwin 27.3.0                                                                                             |
| Machine        | Mac Studio, M2 Max                               | Mac Studio (Mac14,13), M2 Max: 12 cores (8 performance, 4 efficiency), 30-core GPU, 32 GB                                 |
| Metal          | `metalfe-32023.864` (#2339)                      | `metalfe-32023.928.1`; `system_profiler` reports Metal 4                                                                  |
| Xcode          | 26.3, installed with `xcodes` (#2339)            | 27.3 (27C47) at `/Applications/Xcode.app`, licence accepted (`xcrun` answers); `xcodes` is gone                           |
| Unreal Engine  | 5.9.0, CL 61469031                               | the same build (`Engine/Build/Build.version`)                                                                             |
| Node, npm      | (not recorded)                                   | Node 26.13.1, npm 11.20.0                                                                                                 |
| Homebrew, LLVM | LLVM 23.1.7 (`docs/research/linter-commands.md`) | Homebrew 7.0.23, `llvm@23` installed (keg-only: `clang-tidy` is not on the `PATH`)                                        |
| Playwright     | 1.66.1, `chromium_headless_shell-1260`           | the same (pinned)                                                                                                         |
| Power          | (not recorded)                                   | on mains, `lowpowermode 0`, no thermal or performance warning recorded (`pmset -g therm`), sleep held off by `caffeinate` |
| Load           | (per reading)                                    | 9 to 15 (one-minute average) through the session: other sessions were working                                             |

## What changed, in short

- **The story pictures**: 70 of the Launcher's 71 failed by 94 to 6869 pixels, all on the edges of letters (#3423). Redrawn, and two runs after pass (below).
- **macOS now has `timeout`** (`/usr/bin/timeout`, with a man page): the rule that it has none is wrong.
- **The `impeccable` program is gone** from `~/.impeccable`: the reset removed it, and only the owner installs it.
- **Swap is no fixed 10 GiB**: it grows on demand, and read 0 MB in use at a load of 15.
- **The GPU readings are not taken again**: every run that draws waits for the owner's word (#2831). They are listed, each as not testable here.

The tables follow, by area.

## The machine and its limits

| Claim                                                                                                           | Where                                                             | Then, and how read                                         | Now                                                                                                                                                             | State             |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Mac Studio, M2 Max; 12 cores, 8 performance and 4 efficiency                                                    | `docs/agents/owners-mac.md`                                       | #2521, `sysctl`                                            | `system_profiler SPHardwareDataType`: Mac14,13, 12 (8 + 4)                                                                                                      | Verified          |
| 32 GiB of memory                                                                                                | `owners-mac.md`                                                   | #2521                                                      | `hw.memsize` 34359738368                                                                                                                                        | Verified          |
| "with 10 GiB of swap"                                                                                           | `owners-mac.md`                                                   | #2521: 9 of 10 GiB in use after a night of seven agents    | `vm.swapusage` total 0.00M used 0.00M at load 15: macOS makes swap files in `/System/Volumes/VM` as it needs them, so 10 GiB was that night's size, not a limit | Changed           |
| A disk of 460 GiB, "most of it in use"                                                                          | `owners-mac.md`                                                   | #2521: 97 % full, 16 GiB free                              | `df -g /System/Volumes/Data`: 460, 157 used, 279 free (37 %), with 27 worktrees registered                                                                      | Changed           |
| A worktree's install costs about 2 GiB; "about 1.8 GB"                                                          | `owners-mac.md`, `docs/agents/worktree-agents.md`                 | #2521                                                      | `du -sh node_modules` of this worktree after `npm ci`: 1.5 GiB (668 packages, 10 s)                                                                             | Changed           |
| A native compiler takes up to 1.4 GiB (clang-tidy about 0.9)                                                    | `owners-mac.md`, `projects/perihelion/docs/agents/engine-runs.md` | #2521                                                      | pending: `unreal:build` with `/usr/bin/time -l`                                                                                                                 | pending           |
| A built Stage worktree costs about 11 GiB                                                                       | `projects/perihelion/AGENTS.md`, `engine-runs.md`                 | #2521                                                      | pending: `du -sh` after `unreal:build`                                                                                                                          | pending           |
| At most three building agents, another only under a load of 24                                                  | `owners-mac.md`                                                   | the judgement of one night (#2521), not a measured optimum | a rule from the core count, which holds; the night's readings (load 67 to 110) are a dated record                                                               | Verified (cores)  |
| Until the Xcode licence is accepted, every `/usr/bin` developer tool fails, `git` too                           | `owners-mac.md`                                                   | observed after an Xcode update                             | not read: the licence is accepted, and refusing it again takes `sudo`                                                                                           | Not testable here |
| The disk is not case-sensitive (`agents.md` names `AGENTS.md`)                                                  | `tooling/harness/low-risk-merge.ts`                               | observed                                                   | `existsSync('agents.md')` finds `AGENTS.md`; APFS, not case-sensitive                                                                                           | Verified          |
| The scratchpad is emptied at a restart                                                                          | `docs/agents/commands-and-permissions.md`                         | observed (#2831)                                           | not read: it needs a restart                                                                                                                                    | Not testable here |
| After a restart the desktop app's read of the shell environment timed out, and sessions ran the oldest nvm Node | `projects/harness-kit/packages/harness-kit/docs/bin.md`           | #2832, dated                                               | not read: it needs a restart; `~/.nvm` is present again                                                                                                         | Not testable here |

## The shell and the system's tools

All read with the Bash tool of this session, which loads the owner's profile, or with a `zsh` script where it says so.

| Claim                                                                             | Where                                                                                                | Now                                                                                                                | State                            |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| zsh passes an unquoted `$FILES` as one word; a `?` is a glob (`no matches found`) | `commands-and-permissions.md`                                                                        | zsh 5.9: `print foo?bar` stops with `no matches found: foo?bar`                                                    | Verified                         |
| The owner's profile defines one-letter aliases such as `g`                        | `commands-and-permissions.md`                                                                        | 433 aliases, `g=git`, `k=kubectl`, `l`, `x`                                                                        | Verified                         |
| `grep` is a shell function of Claude Code that runs ugrep                         | `commands-and-permissions.md`                                                                        | `type grep`: a shell function from `~/.claude/shell-snapshots/`                                                    | Verified                         |
| BSD `grep` takes an unescaped `)` or `{` as a literal                             | `commands-and-permissions.md`                                                                        | `/usr/bin/grep` 2.6.0-FreeBSD: `grep -E 'a)'` and `grep -E 'a{'` both match                                        | Verified                         |
| `git grep -E` knows no `\b` on macOS, without an error                            | `commands-and-permissions.md`                                                                        | git 2.54.0 (Apple Git-157): `git grep -c -E '\bAGENTS\b' -- AGENTS.md` finds nothing and exits 1; `-P` finds 4     | Verified                         |
| `log` is a builtin of zsh                                                         | `commands-and-permissions.md`                                                                        | `type log`: a shell builtin                                                                                        | Verified                         |
| **macOS has no `timeout` command**                                                | `commands-and-permissions.md`                                                                        | `/usr/bin/timeout` is part of the system (installed with it, man page `timeout(1)`); `timeout 1 sleep 3` exits 124 | **Changed**                      |
| macOS has no `setsid`                                                             | `packages/effect-kit/src/shared/lib/detached-start.ts`, `scripts/check-agent.sh`                     | `command -v setsid` finds nothing                                                                                  | Verified                         |
| macOS's `sh` is not dash                                                          | `docs/conventions/test-files.md`, `packages/updates/AGENTS.md`                                       | `/bin/sh` is bash 3.2.57                                                                                           | Verified                         |
| A Mac's `uptime` prints `load averages: a b c` without commas                     | `packages/repository-checks/src/features/check-log/model/machine-load.ts`                            | `LC_ALL=C uptime`: `load averages: 12.35 10.83 12.57`                                                              | Verified                         |
| A script whose `#!` is indented is not run                                        | `packages/oxlint-config/src/app/lint/no-line-break-escape-in-unindent.ts` (#1443)                    | `spawnSync` of such a file: `ENOEXEC`; the same file with `#!` at the start runs                                   | Verified                         |
| `ARG_MAX` is 1 MiB                                                                | `projects/harness-kit/packages/harness-kit/src/features/lint/model/linter.ts`                        | `getconf ARG_MAX`: 1048576                                                                                         | Verified                         |
| 256 open files by default                                                         | harness-kit `shell-mark-store.ts`, `session-state.ts`                                                | `launchctl limit maxfiles`: 256 soft, unlimited hard                                                               | Verified                         |
| A pipe holds 16 KiB on macOS (64 KiB on Linux)                                    | `packages/effect-kit/tests/shared/lib/run-process.test.ts`, `run-bounded-process.until-exit.test.ts` | pending                                                                                                            | pending                          |
| `/var` is `/private/var`                                                          | `packages/test-kit/src/shared/lib/temporary-files.ts`                                                | `cd /var && pwd -P`: `/private/var`                                                                                | Verified                         |
| `caffeinate` keeps the Mac awake                                                  | harness-kit `keep-awake-options.ts`, `docs/power.md`                                                 | `/usr/bin/caffeinate`; `pmset -g` lists its assertions                                                             | Verified                         |
| macOS's `tar` is bsdtar 3.5.3, libarchive 3.7.4                                   | `projects/release-kit/packages/release-kit/tests/shared/api/archiver.test.ts`                        | `/usr/bin/tar --version`: `bsdtar 3.5.3 - libarchive 3.7.4 zlib/1.2.12 liblzma/5.4.3 bz2lib/1.0.8`                 | Verified                         |
| `/usr/bin/python3` has no numpy                                                   | `projects/perihelion/docs/agents/captures.md`                                                        | pending                                                                                                            | pending                          |
| Spotlight and the event log on the worktrees                                      | `docs/machine-setup.md`                                                                              | left to #3432, which removes that document; `mdutil -s /Users/leon/Workspace` answers "unknown indexing state"     | Not testable here (out of scope) |

## Tools the reset removed or kept

| Claim                                                                                  | Where                                                                           | Now                                                                                                 | State                                |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------ |
| The `impeccable` program is installed in `~/.impeccable`                               | `docs/agents/tools.md`                                                          | no such folder                                                                                      | **Changed**: the owner reinstalls it |
| CodeGraph builds a worktree's index in about 20 s                                      | `docs/agents/tools.md`, harness-kit `docs/session-start.md`                     | `npx codegraph index` in this worktree: 19.9 s at load 14                                           | Verified                             |
| Homebrew's LLVM 23 gives `clang-tidy`                                                  | `projects/perihelion/apps/stage/README.md`, `docs/research/linter-commands.md`  | `llvm` and `llvm@23` are installed; whether the stage finds them is read by `unreal:lint` (pending) | pending                              |
| Xcode within 15.2 to 27.9, "26.3 is what the host runs"; the toolchain asks for 26.1.1 | `projects/perihelion/apps/stage/README.md`, `src/shared/api/xcode-toolchain.ts` | Xcode 27.3 is selected; 27.3 lies in the engine's range                                             | pending: `unreal:build`              |
| The Metal toolchain is downloaded with `xcodebuild -downloadComponent metalToolchain`  | `projects/perihelion/docs/agents/gates.md`, stage `README.md`                   | `xcrun metal --version` answers 32023.928.1, mounted as `MetalToolchainCryptex`                     | Verified                             |
| Playwright's Chromium is installed once                                                | `README.md`, `apps/storybook/README.md`                                         | `chromium_headless_shell-1260` is in `~/Library/Caches/ms-playwright`                               | Verified                             |
| `~/.nvm` holds the Node versions                                                       | harness-kit `docs/bin.md`                                                       | `~/.nvm` is present                                                                                 | Verified                             |

## How long the checks take

| Claim                                                                                                   | Where                                                                 | Then                                                               | Now                                  | State                                                                                   |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------ | --------------------------------------------------------------------------------------- |
| `npm run -s workspace:check` takes seconds                                                              | `docs/agents/work-tracking.md`                                        | (not timed)                                                        | 13.0 s wall, 40.7 s user, at load 13 | Verified                                                                                |
| `npm ci` in a worktree                                                                                  | `docs/agents/worktree-agents.md` ("for minutes" in the main checkout) | #1477                                                              | 10 s for 668 packages at load 15     | Verified (a worktree; the main checkout's install was not run, since subagents read it) |
| The root `npm run check` runs a third as many tasks as processors, and its tests keep their time limits | `README.md`, `package.json`                                           | (`--force` to measure)                                             | pending                              | pending                                                                                 |
| The type checks of the largest apps take 3 to 4 GB each                                                 | `README.md`                                                           | (not stated)                                                       | pending                              | pending                                                                                 |
| The kit's hook answers a line in 127 to 265 ms of CPU on an idle Mac; the bound is 1 s                  | harness-kit `tests/app/cli.repository-config.timing.test.ts`          | (not dated)                                                        | pending                              | pending                                                                                 |
| The meter ends the slowest lines after about two seconds on an M2 Max                                   | harness-kit `docs/session-start.md`                                   | (not dated)                                                        | pending                              | pending                                                                                 |
| The time limits of the test suites (Vitest's 5 s and every longer one a file sets)                      | `docs/conventions/test-runs.md`, each suite                           | each fitted to its suite, most of them under the root check's load | pending: the root check              | pending                                                                                 |

## The story pictures (#3423)

| Claim                                                                                                   | Where                                                                                 | Then                              | Now                                                                                                                                                                                                | State                |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| The Launcher's 71 story pictures match, pixel for pixel (`threshold: 0`, `includeAA: true`), on the Mac | `apps/storybook/src/app/vite.ts`, `projects/perihelion/apps/launcher/tests/pictures/` | drawn on the Mac before the reset | 70 of 71 failed, by 94 to 6869 pixels each, every difference on the edges of letters (looked at for the button, the window frame, the playing Stage and the Launcher moving while a Stage arrives) | **Changed**, redrawn |

- **Why they differ** (inferred): the same Playwright 1.66.1 drew them with the same Chromium build (`chromium_headless_shell-1260`), and the differences lie on the edges of glyphs alone, so the system's text drawing has changed between the two macOS versions. `AppleFontSmoothing` is unset, as it is by default, so no setting of this Mac explains it. `apps/storybook/README.md` already says that a new macOS may draw the pictures anew.
- **What was done**: `vp test --run --project stories --update` in the Launcher's folder after looking at the differences, then two runs without `--update`: 400 of 400 passed at load 9.8 (57.5 s) and at 9.5 (61.3 s). The 71st picture, which matched, has no text.
- **Other projects** have no pictures (`git ls-files '*/tests/pictures/*'` lists the Launcher's alone).

## The Launcher on macOS

The self-update trials of `projects/perihelion/docs/research/launcher-self-update.md` were run by hand on macOS 15.7.2 on 27 December (#3118).

| Claim   | Where | Now | State |
| ------- | ----- | --- | ----- |
| pending |       |     |       |

## Perihelion: the engine without the GPU

Runs that draw nothing: `unreal:build`, `unreal:generate`, `unreal:global-shaders`, `unreal:test`, `unreal:lint`.

| Claim   | Where | Then | Now | State |
| ------- | ----- | ---- | --- | ----- |
| pending |       |      |     |       |

## Perihelion: what the GPU draws

Every reading of a frame's time, a pass's cost or a picture's levels comes from `unreal:bench`, `unreal:capture`, `unreal:game` or `compare:reaches`, which draw. While #2831 is open each such run waits for the owner's word (`projects/perihelion/AGENTS.md`), so none was taken: each claim below stays a record of macOS 15, dated where its document dates it.

pending

## Not from this Mac

Out of scope, and left as they are: readings of other vendors' programs (`docs/research/agent-harnesses.md`, `t3code.md`), of GitHub's runners (`macos-26` labels, the 4-core Linux machines of harness-kit's ADRs 0009 and 0016 and `docs/bin.md`), of vendors' papers and data sheets in Perihelion's research, and every number derived by arithmetic rather than read.
